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

rem ----- сначала свежий main вливается в текущую ветку -----
rem Журналы PROGRESS.md и CREDITS.md пополняют сразу несколько чатов. Для них слияние
rem объединяет строки обеих сторон (merge=union), вместо конфликта. Правило лежит во временном
rem файле и действует только на это слияние.
set "ATTR=%TEMP%\talkingisland-merge.attr"
(echo PROGRESS.md merge=union)> "!ATTR!"
(echo CREDITS.md merge=union)>> "!ATTR!"
"%GIT%" fetch origin
"%GIT%" -c core.attributesFile="!ATTR!" merge --no-edit origin/main -m "Слияние свежего main в !BR!"
if errorlevel 1 (
  echo.
  echo Конфликт при слиянии со свежим main. Слияние отменено, ничего не отправлено.
  "%GIT%" diff --name-only --diff-filter=U
  "%GIT%" merge --abort
  echo Позовите Claude и покажите этот экран.
  pause & exit /b 1
)

rem ----- ветка уже содержит main, поэтому её слияние в main проходит без конфликтов -----
if /i not "!BR!"=="main" (
  "%GIT%" checkout main || ( echo Не удалось перейти на main. & pause & exit /b 1 )
  "%GIT%" merge --ff-only origin/main
  "%GIT%" merge --no-ff "!BR!" -m "Слияние !BR! в main"
  if errorlevel 1 (
    echo.
    echo Не удалось слить ветку в main. Слияние отменено, ничего не отправлено.
    "%GIT%" merge --abort
    "%GIT%" checkout "!BR!"
    echo Позовите Claude и покажите этот экран.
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
