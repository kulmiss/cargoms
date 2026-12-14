#!/bin/sh
# Makes a copy (backup) of both databases every day. Keeps the last 14 days.
mkdir -p /backups
while true; do
  STAMP=$(date +%Y-%m-%d_%H%M)
  for DB in cargoms cargoms_demo; do
    pg_dump -h db -U postgres -Fc "$DB" > "/backups/${DB}_${STAMP}.dump" && echo "Backup done: ${DB}_${STAMP}.dump"
  done
  find /backups -name "*.dump" -mtime +14 -delete
  sleep 86400
done
