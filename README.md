# Retro Performance Telemetry Console

A vintage steampunk single-page telemetry console for monitoring up to **two live LLM inference endpoints** side-by-side across **3-Dial**, **6-Dial**, **Dual-6**, and **12-Dial** modes — with zero external Python or frontend dependencies.

## Highlights

- **Up to 2 Configurable Inference Endpoints**: Strictly bounded to 2 connection slots so the 3-, 6-, Dual-6, and 12-gauge single-square-page layout stays crisp without scrollbars.
- **2×8 (16-Slot) Gauge-Style Session Lamp Matrix**: Below the `TK/S` gauge and digital readout block sits a small riveted `"SESSIONS"` brass caption plaque and a **2×8 (16-max) panel-mounted matrix** directly on the weathered steel background — configured/allowed sessions install miniature gauge-style emerald-green glass filament lamps (lighting one green filament bulb per active session), while unconfigured slots are sealed with stamped-metal blanking disks.
- **Zero Hardcoded Configuration**: Configure endpoints directly from the built-in **SETUP** page (`config.json` on backend + `localStorage` in browser; template in `config.example.json`).
- **Deploy-Only Cross-Platform Agent (`deploy/retro_telemetry_agent.zip`)**:
  - **OS Support**: Windows & Linux (Python 3.8+ standard library only — zero `pip` installs).
  - **Phase 1 Hardware Support**:
    - **NVIDIA RTX** (discrete VRAM, GPU utilization, temperature, power/limit, PCIe Gen/Width, live `NVML` RX+TX `PCIe GB/s`).
    - **NVIDIA GB10 / DGX Spark** (unified Grace-Blackwell memory fallback, thermal zone fallback, ConnectX-7 InfiniBand/RoCEv2 `RDMA GB/s`, optional sibling cluster peer aggregation).
  - **Local Inference CORS Bridge**: Automatically detects and bridges local **Strata**, **TensorFold**, **vLLM**, **SGLang**, **llama.cpp**, or **OpenAI-compatible** servers over loopback (`127.0.0.1`) with `Access-Control-Allow-Origin: *`, so only the agent needs to run on each target machine.

## Quick Start

### 1. Launch the Dashboard Locally
Double-click `Launch-Dashboard.bat` or run:
```bash
python relay_server.py
```
This serves the console at `http://127.0.0.1:8025/index.html`, provides `/api/config` persistence (`config.json`), and serves `/api/agent.zip` with optional pre-baked launcher defaults.

### 2. Deploy the Telemetry Agent on Target Machines (Windows or Linux)
Download **`retro_telemetry_agent.zip`** from the **SETUP** page (or copy `deploy/retro_telemetry_agent.zip`) to each target inference machine:

- **Windows (RTX / GB10)**:
  Extract the ZIP and double-click `start_agent_windows.bat` (or run `python telemetry_agent.py --port 8026 --inference-url http://127.0.0.1:8024`).
- **Linux (RTX / GB10 / DGX Spark)**:
  ```bash
  unzip retro_telemetry_agent.zip -d retro-agent && cd retro-agent
  ./start_agent_linux.sh --daemon
  ```
  For multi-node GB10 clusters, start the agent on each node and enter sibling `host:8026` addresses in **Cluster Peer Agents** (or pass `--peers <node2-ip>:8026`).

### 3. Connect Endpoints
Click **SETUP** in the top switchgear bar, choose **Agent Only (Win / Linux)** (or **Direct URL**), enter `http://<target-ip>:8026`, click **⚡ TEST CONNECTION**, and click **SAVE & CONNECT**.
