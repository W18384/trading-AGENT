#!/usr/bin/env bash
# ==============================================================================
# trading-AGENT Linux/macOS 一键启动脚本
# ==============================================================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=================================================================="
echo "  🚀 trading-AGENT AI 量化投研与自动盯盘系统"
echo "=================================================================="

# 检查虚拟环境
if [ -f ".venv/bin/python" ]; then
    PYTHON_EXEC=".venv/bin/python"
elif [ -f "venv/bin/python" ]; then
    PYTHON_EXEC="venv/bin/python"
else
    PYTHON_EXEC="python3"
fi

echo "[1/2] 正在检查 Python 环境 ($($PYTHON_EXEC --version))..."
echo "[2/2] 启动前后端服务引擎..."

$PYTHON_EXEC start.py
