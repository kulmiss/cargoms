@echo off
REM Get the newest code from GitHub and restart CargoMS.
git pull
docker compose up -d --build
echo CargoMS is updated.
pause
