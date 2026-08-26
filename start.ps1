# trading-AGENT 前后端一键启动 (PowerShell)
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$venvPython = Join-Path $rootDir ".venv\Scripts\python.exe"

Write-Host "==================================================================" -ForegroundColor Cyan
Write-Host " 🚀 trading-AGENT AI 量化投研与自动盯盘系统 (Vue 3 前后端分离版)" -ForegroundColor Green
Write-Host "==================================================================" -ForegroundColor Cyan

if (Test-Path $venvPython) {
    & $venvPython (Join-Path $rootDir "start.py")
} else {
    python (Join-Path $rootDir "start.py")
}
