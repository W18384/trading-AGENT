@echo off
chcp 65001 > nul
title trading-AGENT 前后端一键启动

echo ==================================================================
echo   🚀 trading-AGENT AI 量化投研与自动盯盘系统 (Vue 3 前后端分离版)
echo ==================================================================
echo.

set ROOT_DIR=%~dp0
set VENV_PYTHON=%ROOT_DIR%.venv\Scripts\python.exe

if exist "%VENV_PYTHON%" (
    "%VENV_PYTHON%" "%ROOT_DIR%start.py"
) else (
    python "%ROOT_DIR%start.py"
)

pause
