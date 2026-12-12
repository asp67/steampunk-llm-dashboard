========================================================================
 STEAMPUNK LLM PERFORMANCE DASHBOARD — TELEMETRY AGENT (WIN + LINUX)
========================================================================

Supports:
  - Hardware : NVIDIA RTX GPUs (VRAM, PCIe Gen/Width, live PCIe GB/s)
               NVIDIA GB10 / DGX Spark (Unified Memory, ConnectX-7 RoCEv2)
  - OS       : Windows & Linux (Python 3.8+ stdlib only — zero pip installs)
  - Engines  : Bridges local Basalt, Strata, TensorFold, llama.cpp, vLLM, SGLang,
               or OpenAI-compatible inference endpoints with CORS enabled,
               so the dashboard frontend only needs to connect to this agent.

QUICK START (WINDOWS)
---------------------
1. Extract this folder on the target Windows machine.
2. Double-click `start_agent_windows.bat`
   (or run: `python telemetry_agent.py --port 8026 --inference-url http://127.0.0.1:8024`)
3. Allow TCP port 8026 through Windows Firewall if connecting from another PC.

QUICK START (LINUX / DGX SPARK GB10)
------------------------------------
1. Extract on the target Linux machine:
     unzip steampunk_telemetry_agent.zip -d steampunk-agent && cd steampunk-agent
2. Run in foreground:
     ./start_agent_linux.sh
   Or run detached in background:
     ./start_agent_linux.sh --daemon
3. For multi-node GB10 clusters (e.g. 2-node DGX Spark), run the agent on
   both nodes and either add the sibling node IP in the dashboard's
   "Cluster Peer Agents" field or start Rank 0 with:
     ./start_agent_linux.sh --peers <rank1-ip>:8026

DASHBOARD CONNECTION
--------------------
Open the Steampunk LLM Performance Dashboard -> flip SETUP -> set Connection
Method to "Agent Only (Win / Linux)" and enter `http://<this-machine-ip>:8026`.
