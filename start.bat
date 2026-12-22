@echo off
REM Start CargoMS on this Windows computer. Docker Desktop must be open.
echo Starting CargoMS... The first time can take 5 to 10 minutes.
docker compose up -d --build
if errorlevel 1 (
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
