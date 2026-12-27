@echo off
REM Stop CargoMS. Your data is kept.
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
if defined DISTRO (set STOP=wsl.exe -d "%DISTRO%" --exec bash -lc "cd '%FOLDER%' && docker compose down") else set STOP=docker compose down
%STOP% || (
  echo.
  echo CargoMS is NOT stopped. Is Docker Desktop open and running? Your data is safe.
  pause
  exit /b 1
)
echo CargoMS is stopped. Your data is safe.
pause
