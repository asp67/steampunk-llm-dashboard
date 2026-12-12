#!/usr/bin/env python3
"""Steampunk LLM Performance Dashboard — Cross-Platform Telemetry & Inference Bridge Agent.

Zero external dependencies (Python 3.8+ standard library only).
Supports:
  - Operating Systems : Windows & Linux
  - GPU / SoC Targets : NVIDIA RTX series (discrete VRAM + PCIe Gen/Width + PCIe GB/s)
                        NVIDIA GB10 / Grace Blackwell (unified memory + ConnectX-7 RoCEv2 RDMA)
  - Local Inference   : Bridges local Strata, Basalt, TensorFold, vLLM, SGLang, llama.cpp, or OpenAI-compatible
                        endpoints over loopback so the browser frontend only needs to connect to this agent.

Endpoints exposed (all with Access-Control-Allow-Origin: *):
  - GET /health                         -> Agent identity, OS, detected hardware profile (rtx | gb10)
  - GET /hw                             -> Live 1 Hz hardware sensor snapshot (backwards-compatible)
  - GET /telemetry?inference_url=...    -> Combined hardware + local inference telemetry snapshot
"""
import argparse
import ctypes
import glob
import http.server
import ipaddress
import json
import os
from pathlib import Path
import platform
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

AGENT_VERSION = "1.0.0"
IS_WINDOWS = platform.system().lower() == "windows"
IS_LINUX = platform.system().lower() == "linux"
HOST = socket.gethostname()


# =============================================================================
# 1. HOST SYSTEM RAM & CPU TELEMETRY (PURE STDLIB: WINDOWS KERNEL32 / LINUX /PROC)
# =============================================================================
if IS_WINDOWS:
    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_ulong),
            ("dwMemoryLoad", ctypes.c_ulong),
            ("ullTotalPhys", ctypes.c_ulonglong),
            ("ullAvailPhys", ctypes.c_ulonglong),
            ("ullTotalPageFile", ctypes.c_ulonglong),
            ("ullAvailPageFile", ctypes.c_ulonglong),
            ("ullTotalVirtual", ctypes.c_ulonglong),
            ("ullAvailVirtual", ctypes.c_ulonglong),
            ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
        ]

    class FILETIME(ctypes.Structure):
        _fields_ = [("dwLowDateTime", ctypes.c_ulong), ("dwHighDateTime", ctypes.c_ulong)]


def read_host_memory():
    """Return (used_bytes, total_bytes) for host system RAM."""
    if IS_WINDOWS:
        try:
            st = MEMORYSTATUSEX()
            st.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(st)):
                total = int(st.ullTotalPhys)
                avail = int(st.ullAvailPhys)
                return max(0, total - avail), total
        except Exception:
            pass
    elif IS_LINUX:
        try:
            info = {}
            with open("/proc/meminfo", "r", encoding="utf-8") as f:
                for line in f:
                    parts = line.split(":")
                    if len(parts) == 2:
                        k = parts[0].strip()
                        v = parts[1].strip().split()[0]
                        info[k] = int(v) * 1024
            total = info.get("MemTotal", 0)
            avail = info.get("MemAvailable", info.get("MemFree", 0))
            if total > 0:
                return max(0, total - avail), total
        except Exception:
            pass
    return 0, 0


def _read_cpu_Raw():
    """Return (busy_ticks, total_ticks) for 1 Hz host CPU % delta."""
    if IS_WINDOWS:
        try:
            idle, kernel, user = FILETIME(), FILETIME(), FILETIME()
            if ctypes.windll.kernel32.GetSystemTimes(
                ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user)
            ):
                i = (idle.dwHighDateTime << 32) | idle.dwLowDateTime
                k = (kernel.dwHighDateTime << 32) | kernel.dwLowDateTime
                u = (user.dwHighDateTime << 32) | user.dwLowDateTime
                total = k + u
                busy = max(0, total - i)
                return busy, total
        except Exception:
            pass
    elif IS_LINUX:
        try:
            with open("/proc/stat", "r", encoding="utf-8") as f:
                first = f.readline().split()
            if first and first[0] == "cpu":
                vals = [int(x) for x in first[1:]]
                idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
                total = sum(vals)
                return max(0, total - idle), total
        except Exception:
            pass
    return 0, 0


# =============================================================================
# 2. LINUX THERMAL & INFINIBAND / ROCEV2 / NIC COUNTERS (GB10 & LINUX NODES)
# =============================================================================
def read_linux_thermal_temp():
    if not IS_LINUX:
        return 0.0
    best = 0.0
    for p in glob.glob("/sys/class/thermal/thermal_zone*/temp"):
        try:
            with open(p, "r", encoding="utf-8") as f:
                v = float(f.read().strip())
                if v > 1000:
                    v /= 1000.0
                if 10.0 < v < 125.0 and v > best:
                    best = v
        except Exception:
            pass
    return best


def read_cpu_temperature():
    """Return the hottest CPU sensor on Linux, or None without a CPU sensor."""
    if not IS_LINUX:
        return None

    paths = []
    for device in Path("/sys/class/hwmon").glob("hwmon*"):
        try:
            name = (device / "name").read_text(encoding="ascii").strip()
        except OSError:
            continue
        if name in {"coretemp", "k10temp", "zenpower"}:
            paths.extend(device.glob("temp*_input"))

    for zone in Path("/sys/class/thermal").glob("thermal_zone*"):
        try:
            name = (zone / "type").read_text(encoding="ascii").strip()
        except OSError:
            continue
        if name.startswith(("x86_pkg_temp", "cpu-thermal", "cpu_thermal")):
            paths.append(zone / "temp")

    temperatures = []
    for path in paths:
        try:
            value = int(path.read_text(encoding="ascii")) / 1000
        except (OSError, ValueError):
            continue
        if 0 < value <= 125:
            temperatures.append(value)
    return round(max(temperatures), 1) if temperatures else None


def read_roce_bytes():
    """Sum InfiniBand / ConnectX-7 RoCEv2 hardware port_rcv_data + port_xmit_data (4-byte words)."""
    if not IS_LINUX:
        return 0, False
    paths = glob.glob("/sys/class/infiniband/*/ports/*/counters/port_*_data")
    if not paths:
        return 0, False
    total_words = 0
    found = False
    for path in paths:
        if path.endswith(("port_rcv_data", "port_xmit_data")):
            try:
                with open(path, "r", encoding="utf-8") as f:
                    total_words += int(f.read().strip())
                    found = True
            except Exception:
                pass
    return total_words * 4, found


def read_netdev_bytes():
    """Fallback aggregate non-loopback NIC rx+tx bytes on Linux/Windows."""
    if IS_LINUX:
        total = 0
        try:
            with open("/proc/net/dev", "r", encoding="utf-8") as f:
                for line in f.readlines()[2:]:
                    if ":" not in line:
                        continue
                    iface, rest = line.split(":", 1)
                    iface = iface.strip()
                    if iface == "lo" or iface.startswith(("docker", "veth", "br-", "virbr")):
                        continue
                    cols = rest.split()
                    if len(cols) >= 9:
                        total += int(cols[0]) + int(cols[8])
        except Exception:
            pass
        return total
    return 0


# =============================================================================
# 3. ZERO-DEPENDENCY NVML (CTYPES) + NVIDIA-SMI FALLBACK FOR RTX & GB10
# =============================================================================
class _NvmlUtil(ctypes.Structure):
    _fields_ = [("gpu", ctypes.c_uint), ("memory", ctypes.c_uint)]


class _NvmlMemory(ctypes.Structure):
    _fields_ = [
        ("total", ctypes.c_ulonglong),
        ("free", ctypes.c_ulonglong),
        ("used", ctypes.c_ulonglong),
    ]


def _load_nvml():
    candidates = (
        ["nvml.dll", r"C:\Program Files\NVIDIA Corporation\NVSMI\nvml.dll"]
        if IS_WINDOWS
        else ["libnvidia-ml.so.1", "libnvidia-ml.so"]
    )
    loader = ctypes.WinDLL if IS_WINDOWS else ctypes.CDLL
    for path in candidates:
        try:
            lib = loader(path)
            if lib.nvmlInit_v2() == 0:
                return lib
        except Exception:
            continue
    return None


def classify_profile(gpu_name, forced_profile, has_ib_roce=False, vram_total=0):
    if forced_profile in ("rtx", "gb10"):
        return forced_profile
    upper = (gpu_name or "").upper()
    if any(tag in upper for tag in ("GB10", "GB200", "GH200", "GRACE", "SPARK")):
        return "gb10"
    if has_ib_roce and vram_total == 0 and gpu_name:
        return "gb10"
    return "rtx"


STATE_LOCK = threading.Lock()
STATE = {
    "agent_version": AGENT_VERSION,
    "host": HOST,
    "os": platform.system(),
    "arch_profile": "rtx",
    "gpu_name": "",
    "gpu_count": 0,
    "gpu_util": 0.0,
    "temp_c": 0.0,
    "power_w": 0.0,
    "power_limit_w": 0.0,
    "vram_used_bytes": 0,
    "vram_total_bytes": 0,
    "unified_memory": False,
    "pcie_gen": 0,
    "pcie_gen_max": 0,
    "pcie_width": 0,
    "pcie_rx_mb_s": 0.0,
    "pcie_tx_mb_s": 0.0,
    "pcie_gb_s": 0.0,
    "roce_gb_s": 0.0,
    "net_gbps": 0.0,
    "cpu_pct": 0.0,
    "cpu_temp_c": None,
    "ram_used_bytes": 0,
    "ram_total_bytes": 0,
}


def host_and_fabric_loop():
    """1 Hz loop updating host CPU %, RAM, and RoCEv2 / NIC fabric throughput."""
    prev_busy, prev_tot = _read_cpu_Raw()
    prev_roce, has_roce = read_roce_bytes()
    prev_net = read_netdev_bytes()
    prev_ts = time.monotonic()

    while True:
        time.sleep(1.0)
        now_ts = time.monotonic()
        dt = max(0.2, now_ts - prev_ts)
        prev_ts = now_ts

        cur_busy, cur_tot = _read_cpu_Raw()
        d_tot = cur_tot - prev_tot
        cpu_pct = (100.0 * max(0, cur_busy - prev_busy) / d_tot) if d_tot > 0 else 0.0
        prev_busy, prev_tot = cur_busy, cur_tot

        ram_used, ram_total = read_host_memory()
        cpu_temp = read_cpu_temperature()

        cur_roce, has_roce = read_roce_bytes()
        cur_net = read_netdev_bytes()
        if has_roce:
            delta_bytes = max(0, cur_roce - prev_roce)
        else:
            delta_bytes = max(0, cur_net - prev_net)
        prev_roce, prev_net = cur_roce, cur_net

        fabric_gb_s = delta_bytes / 1073741824.0 / dt
        net_gbps = (delta_bytes * 8.0) / 1e9 / dt

        with STATE_LOCK:
            STATE["cpu_pct"] = round(min(100.0, max(0.0, cpu_pct)), 1)
            STATE["cpu_temp_c"] = cpu_temp
            STATE["ram_used_bytes"] = ram_used
            STATE["ram_total_bytes"] = ram_total
            STATE["roce_gb_s"] = round(fabric_gb_s, 3)
            STATE["net_gbps"] = round(net_gbps, 3)
            if STATE["unified_memory"] or (STATE["arch_profile"] == "gb10" and STATE["vram_total_bytes"] == 0):
                STATE["unified_memory"] = True
                STATE["vram_used_bytes"] = ram_used
                STATE["vram_total_bytes"] = ram_total


def nvml_poll_loop(nvml, forced_profile):
    """1 Hz zero-subprocess NVML hardware sampler for RTX and GB10."""
    cnt = ctypes.c_uint(0)
    nvml.nvmlDeviceGetCount_v2(ctypes.byref(cnt))
    n_gpus = int(cnt.value)
    handles = []
    names = []
    for i in range(n_gpus):
        h = ctypes.c_void_p()
        if nvml.nvmlDeviceGetHandleByIndex_v2(i, ctypes.byref(h)) == 0:
            handles.append(h)
            buf = ctypes.create_string_buffer(96)
            if nvml.nvmlDeviceGetName(h, buf, 96) == 0:
                names.append(buf.value.decode("utf-8", errors="replace").strip())

    primary_name = names[0] if names else "NVIDIA GPU"
    _, has_roce = read_roce_bytes()

    while True:
        total_util = 0.0
        max_temp = 0.0
        sum_pwr = 0.0
        sum_lim = 0.0
        sum_vram_used = 0
        sum_vram_tot = 0
        pcie_gen = 0
        pcie_gen_max = 0
        pcie_width = 0
        sum_rx_kb = 0
        sum_tx_kb = 0

        for idx, h in enumerate(handles):
            ut = _NvmlUtil()
            if nvml.nvmlDeviceGetUtilizationRates(h, ctypes.byref(ut)) == 0:
                total_util += float(ut.gpu)

            tp = ctypes.c_uint(0)
            if nvml.nvmlDeviceGetTemperature(h, 0, ctypes.byref(tp)) == 0 and tp.value > 0:
                max_temp = max(max_temp, float(tp.value))

            pw = ctypes.c_uint(0)
            if nvml.nvmlDeviceGetPowerUsage(h, ctypes.byref(pw)) == 0:
                sum_pwr += pw.value / 1000.0

            pl = ctypes.c_uint(0)
            if nvml.nvmlDeviceGetPowerManagementLimit(h, ctypes.byref(pl)) == 0:
                sum_lim += pl.value / 1000.0

            mem = _NvmlMemory()
            if nvml.nvmlDeviceGetMemoryInfo(h, ctypes.byref(mem)) == 0 and mem.total > 0:
                sum_vram_used += int(mem.used)
                sum_vram_tot += int(mem.total)

            if idx == 0:
                cg, mg, cw = ctypes.c_uint(0), ctypes.c_uint(0), ctypes.c_uint(0)
                if nvml.nvmlDeviceGetCurrPcieLinkGeneration(h, ctypes.byref(cg)) == 0:
                    pcie_gen = int(cg.value)
                if nvml.nvmlDeviceGetMaxPcieLinkGeneration(h, ctypes.byref(mg)) == 0:
                    pcie_gen_max = int(mg.value)
                if nvml.nvmlDeviceGetCurrPcieLinkWidth(h, ctypes.byref(cw)) == 0:
                    pcie_width = int(cw.value)

            rx_kb, tx_kb = ctypes.c_uint(0), ctypes.c_uint(0)
            if nvml.nvmlDeviceGetPcieThroughput(h, 1, ctypes.byref(rx_kb)) == 0:
                sum_rx_kb += int(rx_kb.value)
            if nvml.nvmlDeviceGetPcieThroughput(h, 0, ctypes.byref(tx_kb)) == 0:
                sum_tx_kb += int(tx_kb.value)

        if max_temp <= 0.0:
            max_temp = read_linux_thermal_temp()

        arch = classify_profile(primary_name, forced_profile, has_roce, sum_vram_tot)
        unified = sum_vram_tot == 0
        ram_u, ram_t = read_host_memory()
        if unified:
            sum_vram_used, sum_vram_tot = ram_u, ram_t

        rx_mb = sum_rx_kb / 1024.0
        tx_mb = sum_tx_kb / 1024.0
        pcie_gb = (sum_rx_kb + sum_tx_kb) / 1048576.0
        avg_util = (total_util / len(handles)) if handles else 0.0

        with STATE_LOCK:
            STATE["gpu_name"] = primary_name
            STATE["gpu_count"] = max(1, n_gpus)
            STATE["arch_profile"] = arch
            STATE["gpu_util"] = round(avg_util, 1)
            STATE["temp_c"] = round(max_temp, 1)
            STATE["power_w"] = round(sum_pwr, 2)
            STATE["power_limit_w"] = round(sum_lim, 1)
            STATE["unified_memory"] = unified
            STATE["vram_used_bytes"] = sum_vram_used
            STATE["vram_total_bytes"] = sum_vram_tot
            STATE["pcie_gen"] = pcie_gen
            STATE["pcie_gen_max"] = pcie_gen_max or pcie_gen
            STATE["pcie_width"] = pcie_width
            STATE["pcie_rx_mb_s"] = round(rx_mb, 2)
            STATE["pcie_tx_mb_s"] = round(tx_mb, 2)
            STATE["pcie_gb_s"] = round(pcie_gb, 3)

        time.sleep(1.0)


def nvidia_smi_fallback_loop(forced_profile):
    """Persistent `nvidia-smi -l 1` fallback when NVML shared library is unavailable."""
    cmd = [
        "nvidia-smi",
        "--query-gpu=name,utilization.gpu,temperature.gpu,power.draw,power.limit,memory.used,memory.total,pcie.link.gen.current,pcie.link.gen.max,pcie.link.width.current",
        "--format=csv,noheader,nounits",
        "-l",
        "1",
    ]
    _, has_roce = read_roce_bytes()

    def _f(val, default=0.0):
        val = (val or "").strip()
        if not val or "N/A" in val.upper():
            return default
        try:
            return float(val)
        except Exception:
            return default

    while True:
        try:
            proc = subprocess.Popen(
                cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, bufsize=1
            )
            for line in proc.stdout:
                parts = [p.strip() for p in line.strip().split(",")]
                if len(parts) < 3:
                    continue
                g_name = parts[0] or "NVIDIA GPU"
                g_util = _f(parts[1], 0.0)
                g_temp = _f(parts[2], 0.0) or read_linux_thermal_temp()
                g_pwr = _f(parts[3], 0.0) if len(parts) > 3 else 0.0
                g_lim = _f(parts[4], 0.0) if len(parts) > 4 else 0.0
                m_used_mb = _f(parts[5], 0.0) if len(parts) > 5 else 0.0
                m_tot_mb = _f(parts[6], 0.0) if len(parts) > 6 else 0.0
                p_gen = int(_f(parts[7], 0)) if len(parts) > 7 else 0
                p_gmax = int(_f(parts[8], 0)) if len(parts) > 8 else p_gen
                p_wid = int(_f(parts[9], 0)) if len(parts) > 9 else 0

                v_used = int(m_used_mb * 1048576)
                v_tot = int(m_tot_mb * 1048576)
                arch = classify_profile(g_name, forced_profile, has_roce, v_tot)
                unified = v_tot == 0
                if unified:
                    v_used, v_tot = read_host_memory()

                with STATE_LOCK:
                    STATE["gpu_name"] = g_name
                    STATE["gpu_count"] = 1
                    STATE["arch_profile"] = arch
                    STATE["gpu_util"] = round(g_util, 1)
                    STATE["temp_c"] = round(g_temp, 1)
                    STATE["power_w"] = round(g_pwr, 2)
                    STATE["power_limit_w"] = round(g_lim, 1)
                    STATE["unified_memory"] = unified
                    STATE["vram_used_bytes"] = v_used
                    STATE["vram_total_bytes"] = v_tot
                    STATE["pcie_gen"] = p_gen
                    STATE["pcie_gen_max"] = p_gmax or p_gen
                    STATE["pcie_width"] = p_wid
            proc.wait()
        except Exception:
            with STATE_LOCK:
                STATE["temp_c"] = round(read_linux_thermal_temp(), 1)
                if forced_profile in ("rtx", "gb10"):
                    STATE["arch_profile"] = forced_profile
        time.sleep(2.0)


# =============================================================================
# 4. LOCAL INFERENCE ENGINE AUTO-BRIDGE (STRATA / TENSORFOLD / VLLM / LLAMA.CPP)
# =============================================================================
_MODELS_CACHE = {}  # base_url -> (timestamp, parsed_json)
_PROPS_CACHE = {}   # base_url -> (timestamp, parsed_json)
_PEER_CACHE = {}    # peer_url -> (timestamp, parsed_json)


_CGNAT_NET = ipaddress.ip_network("100.64.0.0/10")  # Tailscale / Carrier-Grade NAT


def _is_private_or_loopback_ip(ip_str):
    try:
        addr = ipaddress.ip_address(ip_str)
        return addr.is_loopback or addr.is_private or addr.is_link_local or (addr in _CGNAT_NET)
    except ValueError:
        return False


def _is_allowed_local_or_lan_target(url_str):
    """Restrict agent inference/peer bridging to loopback, private LAN, and Tailscale addresses."""
    try:
        p = urllib.parse.urlparse(url_str)
        if p.scheme not in ("http", "https") or not p.hostname:
            return False
        h = p.hostname.lower().strip("[]")
        if h in ("localhost", "127.0.0.1", "::1") or h == HOST.lower():
            return True
        if _is_private_or_loopback_ip(h):
            return True
        # Resolve local/mDNS/LAN hostnames (e.g. gpu-node-2 or node.local) and verify private IP
        if "." not in h or h.endswith((".local", ".lan", ".home", ".internal")):
            resolved = socket.gethostbyname(h)
            return _is_private_or_loopback_ip(resolved)
        return False
    except Exception:
        return False


def _http_get(url, timeout=1.0, auth_header=None):
    req = urllib.request.Request(url)
    if auth_header:
        req.add_header("Authorization", auth_header)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        ctype = resp.headers.get("Content-Type", "")
        return resp.status, ctype, raw


def probe_inference(base_url, auth_header=None):
    """Probe the local inference engine and return raw/structured telemetry for the frontend."""
    if not base_url or base_url.lower() in ("none", "off", "disabled"):
        return {"configured_url": "", "reachable": False, "engine_kind": "none"}

    base = base_url.rstrip("/")
    if not _is_allowed_local_or_lan_target(base):
        return {"configured_url": base, "reachable": False, "error": "blocked_non_lan_target"}

    out = {
        "configured_url": base,
        "reachable": False,
        "engine_kind": "unknown",
        "metrics_json": None,
        "metrics_prom": None,
        "health_json": None,
        "models_json": None,
        "slots_json": None,
        "props_json": None,
    }

    # 1. Probe /metrics (Strata & Basalt return JSON; TensorFold / vLLM / SGLang / llama.cpp return Prometheus text)
    try:
        st, ctype, raw = _http_get(f"{base}/metrics", timeout=1.05, auth_header=auth_header)
        if st == 200 and raw:
            out["reachable"] = True
            stripped = raw.lstrip()
            if stripped.startswith("{"):
                mj = json.loads(stripped)
                out["metrics_json"] = mj
                if isinstance(mj, dict) and ("engine" in mj or "live" in mj or "hardware" in mj):
                    eng_d = mj.get("engine") if isinstance(mj.get("engine"), dict) else {}
                    live_d = mj.get("live") if isinstance(mj.get("live"), dict) else {}
                    mdls_d = mj.get("models") if isinstance(mj.get("models"), list) else []
                    is_basalt = (
                        "batch_slots" in eng_d
                        or isinstance(live_d.get("slots"), dict)
                        or (mdls_d and isinstance(mdls_d[0], dict) and str(mdls_d[0].get("owned_by") or "").lower() == "basalt")
                    )
                    out["engine_kind"] = "basalt" if is_basalt else "strata"
                    if is_basalt:
                        try:
                            st_s, _, raw_s = _http_get(f"{base}/slots", timeout=0.65, auth_header=auth_header)
                            if st_s == 200 and raw_s and raw_s.lstrip().startswith("["):
                                out["slots_json"] = json.loads(raw_s)
                        except Exception:
                            pass
                    return out
            else:
                out["metrics_prom"] = raw
                if "tensorfold:" in raw:
                    out["engine_kind"] = "tensorfold"
                elif "vllm:" in raw or "sglang:" in raw:
                    out["engine_kind"] = "vllm"
                elif "llamacpp:" in raw:
                    out["engine_kind"] = "llamacpp"
    except Exception:
        pass

    # 2. Probe /health (TensorFold returns rich JSON with live, memory, kv_shard, max_batch_size)
    try:
        st, ctype, raw = _http_get(f"{base}/health", timeout=0.9, auth_header=auth_header)
        if st == 200:
            out["reachable"] = True
            stripped = (raw or "").lstrip()
            if stripped.startswith("{"):
                hj = json.loads(stripped)
                out["health_json"] = hj
                if isinstance(hj, dict) and str(hj.get("service") or "").lower() == "basalt":
                    out["engine_kind"] = "basalt"
                elif isinstance(hj, dict) and ("kv_shard" in hj or "max_batch_size" in hj or "live" in hj):
                    out["engine_kind"] = "tensorfold"
    except Exception:
        pass

    # 3. Cache /v1/models every 30s (for model name & max_model_len / meta.n_ctx on TensorFold / vLLM / llama.cpp)
    now = time.monotonic()
    cached = _MODELS_CACHE.get(base)
    if cached and (now - cached[0] < 30.0):
        out["models_json"] = cached[1]
        if cached[1]:
            out["reachable"] = True
    else:
        try:
            st, _, raw = _http_get(f"{base}/v1/models", timeout=0.85, auth_header=auth_header)
            if st == 200 and raw.lstrip().startswith("{"):
                mdl = json.loads(raw)
                _MODELS_CACHE[base] = (now, mdl)
                out["models_json"] = mdl
                out["reachable"] = True
        except Exception:
            _MODELS_CACHE[base] = (now, None)

    mdl_list = (out["models_json"] or {}).get("data") if isinstance(out["models_json"], dict) else None
    if isinstance(mdl_list, list) and mdl_list and isinstance(mdl_list[0], dict):
        owned_by = str(mdl_list[0].get("owned_by") or "").lower()
        if owned_by == "basalt" and out["engine_kind"] in ("unknown", "openai"):
            out["engine_kind"] = "basalt"
        elif owned_by == "llamacpp" and out["engine_kind"] in ("unknown", "openai"):
            out["engine_kind"] = "llamacpp"
        elif owned_by == "vllm" and out["engine_kind"] in ("unknown", "openai"):
            out["engine_kind"] = "vllm"
        elif out["engine_kind"] == "unknown":
            out["engine_kind"] = "openai"

    # 4. Probe /slots (1 Hz live per-slot decode, prefill & KV token tracking on llama.cpp / Basalt)
    if out["engine_kind"] in ("basalt", "llamacpp", "openai", "unknown") and out["reachable"]:
        try:
            st, _, raw = _http_get(f"{base}/slots", timeout=0.75, auth_header=auth_header)
            if st == 200 and raw.lstrip().startswith("["):
                out["slots_json"] = json.loads(raw)
                if out["engine_kind"] != "basalt":
                    out["engine_kind"] = "llamacpp"
        except Exception:
            pass

    # 5. Cache /props every 30s for llama.cpp (fallback total_slots, n_ctx & model_alias when --no-slots is used)
    if out["engine_kind"] in ("llamacpp", "openai", "unknown") and out["reachable"]:
        p_cached = _PROPS_CACHE.get(base)
        if p_cached and (now - p_cached[0] < 30.0):
            out["props_json"] = p_cached[1]
            if isinstance(p_cached[1], dict):
                if "basalt" in p_cached[1] or str(p_cached[1].get("build_info") or "").lower().startswith("basalt"):
                    out["engine_kind"] = "basalt"
                elif "default_generation_settings" in p_cached[1]:
                    out["engine_kind"] = "llamacpp"
        else:
            try:
                st, _, raw = _http_get(f"{base}/props", timeout=0.75, auth_header=auth_header)
                if st == 200 and raw.lstrip().startswith("{"):
                    prp = json.loads(raw)
                    _PROPS_CACHE[base] = (now, prp)
                    out["props_json"] = prp
                    if isinstance(prp, dict):
                        if "basalt" in prp or str(prp.get("build_info") or "").lower().startswith("basalt"):
                            out["engine_kind"] = "basalt"
                        elif "default_generation_settings" in prp or "total_slots" in prp:
                            out["engine_kind"] = "llamacpp"
                else:
                    _PROPS_CACHE[base] = (now, None)
            except Exception:
                _PROPS_CACHE[base] = (now, None)

    return out


def probe_peers(peer_urls):
    """Optional polling of sibling cluster node HW agents (e.g. Rank 1 GB10 node)."""
    results = []
    for raw_u in peer_urls:
        u = raw_u.strip().rstrip("/")
        if not u:
            continue
        if not u.startswith(("http://", "https://")):
            u = f"http://{u}"
        if ":" not in urllib.parse.urlparse(u).netloc:
            u = f"{u}:8026"
        if not _is_allowed_local_or_lan_target(u):
            continue
        try:
            st, _, body = _http_get(f"{u}/hw", timeout=0.55)
            if st == 200 and body.lstrip().startswith("{"):
                results.append(json.loads(body))
        except Exception:
            pass
    return results


# =============================================================================
# 5. CORS-ENABLED HTTP SERVER (/health, /hw, /telemetry)
# =============================================================================
DEFAULT_INFERENCE_URL = "http://127.0.0.1:8024"
DEFAULT_PEERS = []


class TelemetryAgentHandler(http.server.BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")

    def _reply_json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self._send_cors()
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors()
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)

        with STATE_LOCK:
            hw_snap = dict(STATE)

        if parsed.path in ("/", "/health"):
            self._reply_json(
                200,
                {
                    "ok": True,
                    "agent": "steampunk-telemetry-agent",
                    "version": AGENT_VERSION,
                    "host": hw_snap["host"],
                    "os": hw_snap["os"],
                    "arch_profile": hw_snap["arch_profile"],
                    "gpu_name": hw_snap["gpu_name"],
                    "gpu_count": hw_snap["gpu_count"],
                    "default_inference_url": DEFAULT_INFERENCE_URL,
                },
            )
            return

        if parsed.path == "/hw":
            self._reply_json(200, hw_snap)
            return

        if parsed.path == "/telemetry":
            inf_url = qs.get("inference_url", [DEFAULT_INFERENCE_URL])[0].strip()
            peer_param = qs.get("peers", [""])[0].strip()
            peer_list = [p for p in peer_param.split(",") if p.strip()] if peer_param else list(DEFAULT_PEERS)
            auth = self.headers.get("Authorization")

            inf_data = probe_inference(inf_url, auth_header=auth)
            peers_hw = probe_peers(peer_list) if peer_list else []

            self._reply_json(
                200,
                {
                    "ok": True,
                    "agent_version": AGENT_VERSION,
                    "hw": hw_snap,
                    "peers_hw": peers_hw,
                    "inference": inf_data,
                },
            )
            return

        self._reply_json(404, {"ok": False, "error": "not_found"})

    def log_message(self, fmt, *args):
        pass


def main():
    global DEFAULT_INFERENCE_URL, DEFAULT_PEERS
    parser = argparse.ArgumentParser(description="Steampunk LLM Performance Dashboard Telemetry Agent (RTX & GB10)")
    parser.add_argument("--bind", default=os.environ.get("AGENT_BIND", "0.0.0.0"), help="Bind address (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("AGENT_PORT", "8026")), help="Agent HTTP port (default: 8026)")
    parser.add_argument(
        "--inference-url",
        default=os.environ.get("INFERENCE_URL", "http://127.0.0.1:8024"),
        help="Default local inference engine URL on this machine (default: http://127.0.0.1:8024, or 'none')",
    )
    parser.add_argument(
        "--profile",
        choices=["auto", "rtx", "gb10"],
        default=os.environ.get("HW_PROFILE", "auto").lower(),
        help="Hardware profile: auto (default), rtx, or gb10",
    )
    parser.add_argument(
        "--peers",
        default=os.environ.get("PEER_AGENTS", ""),
        help="Optional comma-separated sibling cluster agent host:port list (e.g. for multi-node GB10)",
    )
    args = parser.parse_args()

    DEFAULT_INFERENCE_URL = args.inference_url
    DEFAULT_PEERS = [p.strip() for p in args.peers.split(",") if p.strip()]

    # Prime initial host RAM reading immediately
    ram_u, ram_t = read_host_memory()
    with STATE_LOCK:
        STATE["ram_used_bytes"] = ram_u
        STATE["ram_total_bytes"] = ram_t

    threading.Thread(target=host_and_fabric_loop, daemon=True).start()

    nvml = _load_nvml()
    if nvml is not None:
        threading.Thread(target=nvml_poll_loop, args=(nvml, args.profile), daemon=True).start()
        mode_str = "NVML (zero-subprocess)"
    else:
        threading.Thread(target=nvidia_smi_fallback_loop, args=(args.profile,), daemon=True).start()
        mode_str = "nvidia-smi stream fallback"

    time.sleep(0.25)
    with STATE_LOCK:
        gname = STATE["gpu_name"] or "Probing GPU..."
        prof = STATE["arch_profile"].upper()

    print(f"============================================================", flush=True)
    print(f" Steampunk LLM Telemetry Agent v{AGENT_VERSION}", flush=True)
    print(f" Host     : {HOST} ({platform.system()})", flush=True)
    print(f" Hardware : {gname} [Profile: {prof} | {mode_str}]", flush=True)
    print(f" Listen   : http://{args.bind}:{args.port}/telemetry", flush=True)
    print(f" Inference: {DEFAULT_INFERENCE_URL}", flush=True)
    print(f"============================================================", flush=True)

    srv = http.server.ThreadingHTTPServer((args.bind, args.port), TelemetryAgentHandler)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping telemetry agent.", flush=True)
        sys.exit(0)


if __name__ == "__main__":
    main()
