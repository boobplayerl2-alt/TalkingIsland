@echo off
chcp 65001 >nul
title Говорящий Остров: проверка перед слиянием в main
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Нужен Node.js 18 или новее: https://nodejs.org/
  pause
  exit /b 1
)
node tools\guard.mjs
if errorlevel 1 (
  echo.
  echo НЕ СЛИВАЙТЕ ветку в main, пока ошибки выше не исправлены.
) else (
  echo.
  echo Можно сливать в main.
)
pause
