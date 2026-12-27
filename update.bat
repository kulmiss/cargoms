@echo off
REM Get the newest code from GitHub and restart CargoMS.
setlocal
REM The folder can be inside Ubuntu (WSL), like \\wsl.localhost\Ubuntu\home\me\cargoms. Windows cannot work in such a
REM folder. Then Ubuntu runs the commands.
set "DISTRO="
for /f "tokens=1,2,* delims=\" %%a in ("%~dp0") do (
  if /i "%%a"=="wsl.localhost" set "DISTRO=%%b"
  if /i "%%a"=="wsl$" set "DISTRO=%%b"
  set "FOLDER=/%%c"
)
if defined DISTRO (set "FOLDER=%FOLDER:\=/%") else cd /d "%~dp0"
if defined DISTRO (set GET=wsl.exe -d "%DISTRO%" --exec bash -lc "cd '%FOLDER%' && git pull --ff-only") else set GET=git pull --ff-only
if defined DISTRO (set START=wsl.exe -d "%DISTRO%" --exec bash -lc "cd '%FOLDER%' && docker compose up -d --build") else set START=docker compose up -d --build
REM All in one block: Windows reads it at once. "git pull" can change this file while it runs.
(
  %GET% || (
    echo.
    echo CargoMS is NOT updated. The newest code could not be downloaded. Look at the text above.
    echo Is the internet working? Then try again. The system still runs with the old code.
    pause
    exit /b 1
  )
  %START% || (
    echo.
    echo CargoMS is NOT updated. The new code is here, but the system could not start with it.
    echo Is Docker Desktop open and running? Open it, wait a minute and try again.
    pause
    exit /b 1
  )
  echo.
  echo CargoMS is updated.
  pause
  exit /b 0
)
