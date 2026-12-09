@echo off
title Retro Performance Telemetry Dashboard (127.0.0.1:8025)
cd /d "%~dp0"
echo Starting local server and config store for Retro Performance Dashboard...
python relay_server.py
