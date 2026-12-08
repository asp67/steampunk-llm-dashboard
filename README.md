# Retro Performance Telemetry Console

A vintage steampunk single-page telemetry console for monitoring up to **two live LLM inference endpoints** side-by-side across **3-Dial**, **6-Dial**, **Dual-6**, and **12-Dial** modes — with zero external Python or frontend dependencies.

## Highlights

- **Photographic faceplate**. The 3-dial mode uses the original Kesselhaus image as its cabinet, bezels, and lower trim. The 6- and 12-dial views rearrange photographed parts around the live gauges.
- **Switchgear**. Turn the left rotary knob to cycle through sources and the middle rotary knob to change dial count. The photographed levers flip to show their state, and RESET MAX springs back after use. Hover over the switches for their functions. Use the far-right knob for setup. Brass plates identify the controls, and yellow lamps mark the selected positions. Click a lower readout to cycle metrics for one endpoint. Dual views keep Slot 1 above Slot 2 in each window.

- **Up to 2 configurable inference endpoints**. Three large LLM dials show TK/S, KV USE, and PREFILL. The 6- and 12-dial views add three smaller hardware dials per endpoint. In Dual-6 and 12-dial modes, the two instrument banks sit side by side where space permits.
- **Lower telemetry strip**. Each visible endpoint has a 2×8 session matrix with one green lamp per active session and metal blanking plugs for unconfigured slots. The strip also holds the live trace and digital hardware readings.
- **Orange warning lamps**. Each dial lights its inset orange lamp when the current reading reaches the red zone.
- **Zero Hardcoded Configuration**: Configure endpoints directly from the built-in **SETUP** page (`config.json` on backend + `localStorage` in browser; template in `config.example.json`).
- **Deploy-Only Cross-Platform Agent (`deploy/retro_telemetry_agent.zip`)**:
  - **OS Support**: Windows & Linux (Python 3.8+ standard library only — zero `pip` installs).
  - **CPU temperature** uses a CPU-specific sensor exposed by Linux or reported by the endpoint. If unavailable, the temperature dial displays the GPU or GB10 node reading under its own label.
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
