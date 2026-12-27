@echo off
REM Start CargoMS on this Windows computer. Docker Desktop must be open.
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
if defined DISTRO (set START=wsl.exe -d "%DISTRO%" --exec bash -lc "cd '%FOLDER%' && docker compose up -d --build") else set START=docker compose up -d --build
echo Starting CargoMS... The first time can take 5 to 10 minutes.
%START% || (
  echo.
  echo Something went wrong. Is Docker Desktop open and running?
  echo If you changed DB_PASSWORD in .env: use only letters, numbers, - and _ .
  pause
  exit /b 1
)
echo.
echo CargoMS is starting. Wait about 30 seconds.
echo Real system:  http://localhost:3000
echo Demo website: http://localhost:3001
timeout /t 30 >nul
start http://localhost:3000
pause
