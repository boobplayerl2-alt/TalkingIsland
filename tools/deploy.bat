@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
title Говорящий Остров: выкладка в main и на сайт
cd /d "%~dp0.."

rem ----- git: системный или из GitHub Desktop -----
set "GIT=git"
where git >nul 2>nul
if errorlevel 1 (
  set "GIT="
  for /d %%D in ("%LOCALAPPDATA%\GitHubDesktop\app-*") do if exist "%%D\resources\app\git\cmd\git.exe" set "GIT=%%D\resources\app\git\cmd\git.exe"
)
if not defined GIT (
  echo Не найден git. Установите GitHub Desktop или Git for Windows.
  pause & exit /b 1
)

rem ----- проверка: конфликтные метки и синтаксис (tools/guard.mjs) -----
where node >nul 2>nul
if errorlevel 1 (
  echo Нет Node.js: проверка пропущена. На сайте её всё равно сделает сборка.
) else (
  node tools\guard.mjs
  if errorlevel 1 (
    echo.
    echo Проверка не прошла: выкладка отменена.
    pause & exit /b 1
  )
)

for /f "delims=" %%B in ('"%GIT%" rev-parse --abbrev-ref HEAD') do set "BR=%%B"
echo.
echo Текущая ветка: !BR!
echo Изменения, которые попадут в выкладку:
"%GIT%" status --short
echo.
choice /m "Закоммитить всё, слить в main и выложить на сайт"
if errorlevel 2 exit /b 0

rem ----- коммит всего, что не исключено .gitignore -----
"%GIT%" add -A
"%GIT%" diff --cached --quiet
if errorlevel 1 (
  "%GIT%" commit -m "Большая земля до 40 уровня, профессии, глава «Пограничье», агатионы и правки" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_0132mN7oRaxLTqtfQec4CTTK"
  if errorlevel 1 ( echo Коммит не удался. & pause & exit /b 1 )
)

rem ----- слияние в main -----
"%GIT%" fetch origin
if /i not "!BR!"=="main" (
  "%GIT%" checkout main || ( echo Не удалось перейти на main. & pause & exit /b 1 )
  "%GIT%" merge --ff-only origin/main
  "%GIT%" merge --no-ff "!BR!" -m "Слияние !BR! в main"
  if errorlevel 1 (
    echo.
    echo Конфликт при слиянии. Слияние отменено, ничего не отправлено.
    "%GIT%" merge --abort
    "%GIT%" checkout "!BR!"
    echo Откройте GitHub Desktop или позовите Claude.
    pause & exit /b 1
  )
)

rem ----- отправка: GitHub Pages соберётся сам (.github/workflows/pages.yml) -----
"%GIT%" push origin main
if errorlevel 1 (
  echo Отправка не удалась. Проверьте вход в GitHub в GitHub Desktop.
  if /i not "!BR!"=="main" "%GIT%" checkout "!BR!"
  pause & exit /b 1
)
if /i not "!BR!"=="main" "%GIT%" checkout "!BR!"
echo.
echo Готово: main отправлен. Сборка сайта идёт во вкладке Actions на GitHub, обычно 2-4 минуты.
pause
