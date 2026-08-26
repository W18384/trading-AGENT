#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
trading-AGENT 前后端一键启动器 (One-Click Launcher)
- 启动 Backend FastAPI (Uvicorn 端口 8000)
- 启动 Frontend Vue 3 + Vite (端口 5173)
- 自动打开浏览器并支持 Ctrl+C 平滑退出
"""
import os
import sys
import time
import subprocess
import webbrowser
import signal

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")

if sys.platform == "win32":
    VENV_PYTHON = os.path.join(ROOT_DIR, ".venv", "Scripts", "python.exe")
    NPM_CMD = "npm.cmd"
else:
    VENV_PYTHON = os.path.join(ROOT_DIR, ".venv", "bin", "python")
    NPM_CMD = "npm"

if not os.path.exists(VENV_PYTHON):
    VENV_PYTHON = sys.executable

processes = []

def cleanup(signum=None, frame=None):
    print("\n[trading-AGENT] 正在安全停止前后端服务...")
    for p in processes:
        try:
            p.terminate()
            p.wait(timeout=2)
        except Exception:
            try:
                p.kill()
            except Exception:
                pass
    print("[trading-AGENT] 所有服务已停止。")
    sys.exit(0)

signal.signal(signal.SIGINT, cleanup)
signal.signal(signal.SIGTERM, cleanup)

def main():
    print("==================================================================")
    print(" 🚀 trading-AGENT AI 量化投研与自动盯盘系统 (Vue 3 前后端分离版)")
    print("==================================================================")

    # 1. 启动 Backend (FastAPI)
    print(f"\n[1/3] 正在启动后端 FastAPI 服务 (http://127.0.0.1:8000)...")
    backend_proc = subprocess.Popen(
        [VENV_PYTHON, "-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", "8000", "--reload"],
        cwd=BACKEND_DIR
    )
    processes.append(backend_proc)

    # 2. 启动 Frontend (Vite + Vue 3)
    print(f"\n[2/3] 正在启动前端 Vue 3 界面 (http://localhost:5173)...")
    frontend_proc = subprocess.Popen(
        [NPM_CMD, "run", "dev"],
        cwd=FRONTEND_DIR,
        shell=True if sys.platform == "win32" else False
    )
    processes.append(frontend_proc)

    # 等待 2 秒后尝试打开前端页面
    time.sleep(2.5)
    print("\n[3/3] 前后端服务就绪！正在打开浏览器...")
    print("   👉 前端界面: http://localhost:5173")
    print("   👉 后端接口: http://127.0.0.1:8000/docs")
    print("   💡 按 Ctrl + C 可一键停止所有服务\n")
    try:
        webbrowser.open("http://localhost:5173")
    except Exception:
        pass

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        cleanup()

if __name__ == "__main__":
    main()
