@echo off
setlocal
title Steampunk Telemetry Agent (RTX / GB10 - Port 8026)
cd /d "%~dp0"

REM Optional environment overrides:
REM   set AGENT_PORT=8026
REM   set INFERENCE_URL=http://127.0.0.1:8024
REM   set HW_PROFILE=auto

python -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    python telemetry_agent.py %*
    goto :end
)

py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)" >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    py -3 telemetry_agent.py %*
    goto :end
)

echo [ERROR] Python 3.8+ was not found in PATH. Please install Python 3 and retry.
pause

:end
