@echo off
chcp 65001 >nul
title Говорящий Остров
cd /d "%~dp0"
where python >nul 2>nul
if %errorlevel%==0 (
  python -c "import sys; sys.exit(0 if sys.version_info[0]==3 else 1)" >nul 2>nul
  if not errorlevel 1 (
    python tools\serve.py
    goto end
  )
)
where py >nul 2>nul
if %errorlevel%==0 (
  py -3 tools\serve.py
  goto end
)
where node >nul 2>nul
if %errorlevel%==0 (
  node tools\serve.mjs
  goto end
)
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1
:end
pause
