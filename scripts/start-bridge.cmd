@echo off
chcp 65001 >nul
title OpenCode Bridge for AI Notes Assistant
node "%~dp0opencode-openai-bridge.mjs"
echo.
echo Bridge stopped. Press any key to close this window.
pause >nul
