@echo off
chcp 65001 >nul
title Говорящий Остров: сервер
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Нужен Node.js 18 или новее: https://nodejs.org/
  pause
  exit /b 1
)
node server\server.mjs
pause
