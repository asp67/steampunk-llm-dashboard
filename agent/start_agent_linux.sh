#!/usr/bin/env bash
# Steampunk LLM Performance Dashboard — Linux Telemetry Agent Launcher (RTX & GB10)
# Usage:
#   ./start_agent_linux.sh                       # Run in foreground (port 8026, local inference 127.0.0.1:8024)
#   ./start_agent_linux.sh --daemon              # Run detached in background (logs to agent.log)
#   ./start_agent_linux.sh --port 8026 --inference-url http://127.0.0.1:8000

set -euo pipefail
cd "$(dirname "$0")"

PY_BIN=""
if command -v python3 >/dev/null 2>&1; then
  PY_BIN="python3"
elif command -v python >/dev/null 2>&1; then
  PY_BIN="python"
else
  echo "[ERROR] Python 3.8+ is required but was not found in PATH." >&2
  exit 1
fi

if [[ "${1:-}" == "--daemon" ]]; then
  shift
  nohup "$PY_BIN" telemetry_agent.py "$@" > agent.log 2>&1 &
  echo "Steampunk Telemetry Agent started in background (PID $!, log: $(pwd)/agent.log)"
  exit 0
fi

exec "$PY_BIN" telemetry_agent.py "$@"
