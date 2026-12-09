#!/usr/bin/env python3
"""Local HTTP server, configuration store (max 2 endpoints), Agent ZIP builder, and CORS bridge.

Zero external dependencies (Python 3.8+ stdlib).
Endpoints:
  - GET  /api/config               -> Load persisted 2-endpoint configuration (config.json)
  - POST /api/config               -> Save 2-endpoint configuration (enforces max 2 connections)
  - GET  /api/agent.zip            -> Download cross-platform Windows+Linux RTX/GB10 agent deploy ZIP
  - GET  /proxy/fetch?url=...      -> Optional CORS bridge for direct inference endpoints without agent
"""
import http.server
import io
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import zipfile

PORT = int(os.environ.get("DASHBOARD_PORT", "8025"))
MAX_ENDPOINTS = 2
ROOT = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.environ.get("DASHBOARD_CONFIG", os.path.join(ROOT, "config.json"))
AGENT_DIR = os.path.join(ROOT, "agent")
DEPLOY_ZIP_PATH = os.path.join(ROOT, "deploy", "steampunk_telemetry_agent.zip")


def default_config():
    """Clean unconfigured 2-slot schema with zero hardcoded personal IPs or model names."""
    return {
        "version": 1,
        "endpoints": [
            {
                "enabled": False,
                "tag": "SYS1",
                "name": "Endpoint 1 (Not Configured)",
                "hwProfile": "rtx",
                "connMode": "agent",
                "agentUrl": "",
                "inferenceUrl": "",
                "peerAgents": "",
                "maxSessions": 0,
            },
            {
                "enabled": False,
                "tag": "SYS2",
                "name": "Endpoint 2 (Not Configured)",
                "hwProfile": "gb10",
                "connMode": "agent",
                "agentUrl": "",
                "inferenceUrl": "",
                "peerAgents": "",
                "maxSessions": 0,
            },
        ],
    }


def sanitize_endpoint(ep, idx):
    if not isinstance(ep, dict):
        ep = {}
    fallback_tag = f"SYS{idx + 1}"
    raw_tag = str(ep.get("tag", "") or "").strip().upper()
    if raw_tag in ("SLOT1", "SLOT2"):
        raw_tag = f"SYS{raw_tag[-1]}"
    raw_tag = (raw_tag or fallback_tag)[:4]
    hw_prof = str(ep.get("hwProfile", "auto") or "auto").strip().lower()
    if hw_prof not in ("auto", "rtx", "gb10"):
        hw_prof = "auto"
    conn_mode = str(ep.get("connMode", "agent") or "agent").strip().lower()
    if conn_mode not in ("agent", "direct"):
        conn_mode = "agent"
    try:
        max_sess = max(0, min(18, int(ep.get("maxSessions", 0) or 0)))
    except Exception:
        max_sess = 0

    return {
        "enabled": bool(ep.get("enabled", False)),
        "tag": raw_tag or fallback_tag,
        "name": str(ep.get("name", "") or f"Endpoint {idx + 1}").strip()[:64],
        "hwProfile": hw_prof,
        "connMode": conn_mode,
        "agentUrl": str(ep.get("agentUrl", "") or "").strip().rstrip("/"),
        "inferenceUrl": str(ep.get("inferenceUrl", "") or "").strip().rstrip("/"),
        "peerAgents": str(ep.get("peerAgents", "") or "").strip(),
        "maxSessions": max_sess,
    }


def load_config():
    if os.path.isfile(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            eps = data.get("endpoints", []) if isinstance(data, dict) else []
            cleaned = [sanitize_endpoint(eps[i] if i < len(eps) else {}, i) for i in range(MAX_ENDPOINTS)]
            return {"version": 1, "configured": True, "endpoints": cleaned}
        except Exception:
            pass
    cfg = default_config()
    cfg["configured"] = False
    return cfg


def save_config(payload):
    if not isinstance(payload, dict):
        raise ValueError("Invalid JSON object")
    if payload.get("reset"):
        if os.path.isfile(CONFIG_PATH):
            try:
                os.remove(CONFIG_PATH)
            except OSError:
                pass
        cfg = default_config()
        cfg["configured"] = False
        return cfg
    eps = payload.get("endpoints", [])
    if not isinstance(eps, list):
        raise ValueError("'endpoints' must be a list")
    # Backend strictly supports a maximum of 2 endpoint connections
    cleaned = [sanitize_endpoint(eps[i] if i < len(eps) else {}, i) for i in range(MAX_ENDPOINTS)]
    out = {"version": 1, "endpoints": cleaned}
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    out["configured"] = True
    return out


def _sanitize_launcher_url(raw_url):
    if not raw_url:
        return None
    s = str(raw_url).strip()
    if s.lower() in ("none", "off", "disabled"):
        return "none"
    p = urllib.parse.urlparse(s if "://" in s else f"http://{s}")
    if p.scheme not in ("http", "https") or not p.netloc:
        return None
    safe = f"{p.scheme}://{p.netloc}{p.path}".rstrip("/")
    if any(ch in safe for ch in ('"', "'", "`", "$", ";", "&", "|", "\n", "\r", "%", "!")):
        return None
    return safe


def build_agent_zip_bytes(custom_port=None, custom_inf_url=None, custom_profile=None):
    """Package cross-platform Windows (.bat) + Linux (.sh, 0755 LF) + Python agent into a deploy ZIP."""
    buf = io.BytesIO()
    now_tuple = time.localtime(time.time())[:6]

    safe_port = None
    if custom_port is not None:
        try:
            pv = int(str(custom_port).strip())
            if 1 <= pv <= 65535:
                safe_port = pv
        except Exception:
            safe_port = None

    safe_inf = _sanitize_launcher_url(custom_inf_url)
    safe_prof = custom_profile if custom_profile in ("auto", "rtx", "gb10") else None

    files = [
        ("telemetry_agent.py", "lf", 0o100755),
        ("start_agent_linux.sh", "lf", 0o100755),
        ("start_agent_windows.bat", "crlf", 0o100644),
        ("README.txt", "lf", 0o100644),
    ]

    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for fname, eol, mode in files:
            src_path = os.path.join(AGENT_DIR, fname)
            if not os.path.isfile(src_path):
                continue
            with open(src_path, "r", encoding="utf-8") as f:
                text = f.read()

            # Optional pre-baked launcher defaults if requested from Configuration Page
            if fname == "start_agent_windows.bat" and (safe_port or safe_inf or safe_prof):
                inject = []
                if safe_port:
                    inject.append(f'if not defined AGENT_PORT set "AGENT_PORT={safe_port}"')
                if safe_inf:
                    inject.append(f'if not defined INFERENCE_URL set "INFERENCE_URL={safe_inf}"')
                if safe_prof:
                    inject.append(f'if not defined HW_PROFILE set "HW_PROFILE={safe_prof}"')
                text = text.replace("cd /d \"%~dp0\"", "cd /d \"%~dp0\"\n" + "\n".join(inject), 1)
            elif fname == "start_agent_linux.sh" and (safe_port or safe_inf or safe_prof):
                inject = []
                if safe_port:
                    inject.append(f'export AGENT_PORT="${{AGENT_PORT:-{safe_port}}}"')
                if safe_inf:
                    inject.append(f'export INFERENCE_URL="${{INFERENCE_URL:-{safe_inf}}}"')
                if safe_prof:
                    inject.append(f'export HW_PROFILE="${{HW_PROFILE:-{safe_prof}}}"')
                text = text.replace('cd "$(dirname "$0")"', 'cd "$(dirname "$0")"\n' + "\n".join(inject), 1)

            normalized = text.replace("\r\n", "\n").replace("\r", "\n")
            if eol == "crlf":
                normalized = normalized.replace("\n", "\r\n")

            zi = zipfile.ZipInfo(filename=fname, date_time=now_tuple)
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.create_system = 3  # Unix permissions metadata preserved on Linux unzip
            zi.external_attr = (mode & 0xFFFF) << 16
            zf.writestr(zi, normalized.encode("utf-8"))

    return buf.getvalue()


def write_static_deploy_zip():
    os.makedirs(os.path.dirname(DEPLOY_ZIP_PATH), exist_ok=True)
    data = build_agent_zip_bytes()
    with open(DEPLOY_ZIP_PATH, "wb") as f:
        f.write(data)
    return len(data)


class DashboardHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/config":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                raw = self.rfile.read(min(length, 65536)).decode("utf-8")
                payload = json.loads(raw) if raw else {}
                saved = save_config(payload)
                self._send_json(200, {"ok": True, "config": saved})
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return
        self._send_json(404, {"ok": False, "error": "not_found"})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(parsed.query)

        if parsed.path == "/api/config":
            self._send_json(200, {"ok": True, "maxEndpoints": MAX_ENDPOINTS, "config": load_config()})
            return

        if parsed.path == "/api/agent.zip":
            port_q = qs.get("port", [None])[0]
            inf_q = qs.get("inference_url", [None])[0]
            prof_q = qs.get("profile", [None])[0]
            zbytes = build_agent_zip_bytes(port_q, inf_q, prof_q)
            self.send_response(200)
            self.send_header("Content-Type", "application/zip")
            self.send_header("Content-Disposition", 'attachment; filename="steampunk_telemetry_agent.zip"')
            self.send_header("Content-Length", str(len(zbytes)))
            self.end_headers()
            self.wfile.write(zbytes)
            return

        if parsed.path == "/proxy/fetch":
            target_url = qs.get("url", [""])[0].strip()
            p = urllib.parse.urlparse(target_url)
            if p.scheme not in ("http", "https") or not p.netloc:
                self._send_json(400, {"error": "Invalid target URL"})
                return
            req = urllib.request.Request(target_url)
            try:
                with urllib.request.urlopen(req, timeout=2.2) as upstream:
                    body = upstream.read()
                    ctype = upstream.headers.get("Content-Type", "application/json")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except urllib.error.HTTPError as exc:
                self._send_json(exc.code, {"error": f"HTTP {exc.code}"})
            except Exception as exc:
                self._send_json(502, {"error": str(exc)})
            return

        if parsed.path in ("/proxy/metrics", "/proxy/health", "/proxy/models"):
            target = qs.get("target", [""])[0].strip().rstrip("/")
            if not target:
                self._send_json(400, {"error": "Missing target query parameter"})
                return
            ep = "/metrics" if parsed.path == "/proxy/metrics" else ("/health" if parsed.path == "/proxy/health" else "/v1/models")
            req = urllib.request.Request(f"{target}{ep}")
            try:
                with urllib.request.urlopen(req, timeout=2.2) as upstream:
                    body = upstream.read()
                    ctype = upstream.headers.get("Content-Type", "application/json")
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            except urllib.error.HTTPError as exc:
                self._send_json(exc.code, {"error": f"HTTP {exc.code}"})
            except Exception as exc:
                self._send_json(502, {"error": str(exc)})
            return

        return super().do_GET()

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    os.chdir(ROOT)
    zsize = write_static_deploy_zip()
    if "--build-zip-only" in sys.argv:
        print(f"Built {DEPLOY_ZIP_PATH} ({zsize} bytes).")
        sys.exit(0)

    url = f"http://127.0.0.1:{PORT}/index.html"
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), DashboardHandler)
    except OSError:
        print(f"Dashboard server is already running at {url} — opening browser.")
        if "--no-open" not in sys.argv:
            webbrowser.open(url)
        sys.exit(0)

    print(f"Steampunk LLM Performance Dashboard running at {url}")
    print(f"Deployable Agent ZIP ready at {DEPLOY_ZIP_PATH} ({zsize} bytes)")
    print("Keep this window minimized while viewing the dashboard (Ctrl+C or close to stop).")
    if "--no-open" not in sys.argv:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
