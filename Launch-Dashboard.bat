@echo off
title Steampunk LLM Performance Dashboard (127.0.0.1:8025)
cd /d "%~dp0"
echo Starting local server and config store for Steampunk LLM Performance Dashboard...
python relay_server.py
