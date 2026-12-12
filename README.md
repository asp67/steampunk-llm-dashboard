# Kesselhaus · Steampunk LLM Performance Dashboard

![Kesselhaus Steampunk LLM Performance Dashboard — 12-Gauge Dual-Endpoint View](assets/preview.png)

A zero-dependency steampunk boiler-house (*Kesselhaus*) telemetry console for monitoring up to **two live LLM inference servers** side-by-side across **3-Gauge**, **6-Gauge**, **Dual-6**, and **12-Gauge** views — supporting **Basalt**, **Strata**, **TensorFold**, **llama.cpp**, and **vLLM** across **NVIDIA RTX** and **NVIDIA GB10 / DGX Spark** hardware.

[![License: MIT](https://img.shields.io/badge/License-MIT-d4a857.svg)](LICENSE)

## Instrument Views (3, 6 & 12 Gauges)

| **3-Gauge Hero View** (`TK/S`, `KV USE`, `PREFILL`) | **6-Gauge Full Node View** (+ `GPU LOAD`, `PCIE / RDMA BW`, `TEMP`) |
| :---: | :---: |
| ![3-Gauge Hero View](assets/preview-3.png) | ![6-Gauge Full Node View](assets/preview-6.png) |

## Highlights

- **Photographic Kesselhaus Cabinet & Dynamic Brass Plaques**:
  - Built on a high-resolution weathered cast-iron and tarnished-brass instrument cabinet (`assets/kesselhaus.png`) paired with a 1:1 minimum-error quilted cast-iron backplate (`assets/kesselhaus-iron.png`).
  - Dynamic 3-slice riveted brass plaques auto-size to render your custom **4-letter Knob Tags** (`SOURCE` switchgear & session banks) and **`KnobTag: DisplayTitle`** nameplates above each gauge bank.
  - Tactile rotary switches (`SOURCE`, `GAUGES`), toggle switches (`IDLE ZERO`, `SIMULATE`, `SETUP`), and a spring-return momentary `RESET MAX` flip switch with glowing indicator lamps.
- **Supported Inference Engines (Auto-Detected)**:
  - **Basalt & Strata** — live JSON `/metrics` + `/slots` (multi-slot concurrency via `live.slots` / `batch_slots`, decode & prefill `tok/s`, elastic KV occupancy, MTP draft acceptance, MoE expert hit rate, and native multi-GPU NVML hardware sensors).
  - **TensorFold** — `/health` + Prometheus `/metrics` (multi-node KV shard pools, NVMe prompt-cache spill, MTP draft acceptance).
  - **llama.cpp** — real-time 1 Hz `/slots` per-slot decode, prefill, and KV token tracking combined with scientific-notation Prometheus `/metrics`, `/v1/models`, and `/props` (including speculative MTP draft acceptance & prefix cache hit rate).
  - **vLLM (V0 & V1)** — live 1 Hz Prometheus `/metrics` + `vllm:cache_config_info` (true uncached prefill compute `tok/s`, inter-token decode `tok/s`, KV pool token capacity & auto concurrency, speculative MTP acceptance, and prefix cache hit rate).
- **18-Slot Session Lamp Matrix (`2×9` Single / `2× 3×6` Dual)**:
  - Each endpoint displays up to **18** concurrent session slots: configured capacity appears as green filament indicator lamps (glowing bright green when active), while unconfigured slots are capped with bronze blanking plugs.
- **Oscillograph & Segmented Digital Readouts**:
  - 60-second live CRT throughput trace plus three amber 7/14-segment digital readout windows with `GB`, `W`, `K`, and `%` unit glyphs (click in single-source mode to toggle between hardware memory/power/context and MTP/cache-hit/slot stats).
- **Zero-Dependency Cross-Platform Telemetry Agent (`deploy/steampunk_telemetry_agent.zip`)**:
  - Runs on **Windows & Linux** using Python 3.8+ standard library only (`ctypes` NVML + `nvidia-smi` fallback — zero `pip` installs).
  - Reads **NVIDIA RTX** (discrete VRAM, GPU load, temperature, power/limit, PCIe Gen/Width, live `PCIe GB/s`) and **NVIDIA GB10 / DGX Spark** (unified memory, CPU/SoC thermal sensors, ConnectX-7 InfiniBand/RoCEv2 `RDMA GB/s`, optional multi-node peer aggregation) and bridges local inference servers with CORS enabled.

## Quick Start

### 1. Launch the Dashboard Locally

Double-click `Launch-Dashboard.bat` or run:

```bash
python relay_server.py
```

This starts the local server at `http://127.0.0.1:8025/index.html`, persists your 2-slot setup in `config.json` (gitignored), provides a built-in LAN CORS proxy (`/proxy/fetch`), and serves pre-configured agent deployment packages (`/api/agent.zip`).

### 2. Deploy the Telemetry Agent on Target Nodes *(Optional for Direct Mode, Recommended for Full GPU/PCIe/RDMA Sensors)*

Download **`steampunk_telemetry_agent.zip`** directly from the in-app **SETUP** panel (or copy `deploy/steampunk_telemetry_agent.zip`) to each target machine:

- **Windows (RTX / GB10)**:
  Extract the ZIP and run `start_agent_windows.bat` (or `python telemetry_agent.py --port 8026 --inference-url http://127.0.0.1:8024`).
- **Linux (RTX / GB10 / DGX Spark)**:
  ```bash
  unzip steampunk_telemetry_agent.zip -d steampunk-agent && cd steampunk-agent
  ./start_agent_linux.sh --daemon
  ```
  For multi-node GB10 clusters, run the agent on each node and enter sibling `<peer-ip>:8026` addresses in **Cluster Peer Agents** (or pass `--peers <node2-ip>:8026`).

### 3. Configure Endpoints

Flip the **`SETUP`** toggle switch on the top right of the console:
- Choose **Agent Only (Win / Linux)** or **Direct URL (+ Opt. Agent)** for up to two endpoints.
- Set a **4-letter Knob Tag**, **Display Title**, and target URLs, click **⚡ TEST CONNECTION**, and click **SAVE & CONNECT** (or flip **`SIMULATE`** on to preview all 12 gauges immediately).

## License

Released under the [MIT License](LICENSE).
