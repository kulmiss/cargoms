#!/bin/sh
# The database "health check". Docker runs it every few seconds inside the database box.
# 1. Is the database answering?
# 2. One time after each start: make the password of the user "postgres" the same as DB_PASSWORD
#    in the .env file. So you can change the password in .env at any time, also on a computer that
#    already has data. Nothing is lost. (Inside the box the database lets us in without a password.)
pg_isready -U postgres -q || exit 1
DONE=/tmp/cargoms-password-done
[ -f "$DONE" ] && exit 0
PW="${POSTGRES_PASSWORD:-postgres}"
case "$PW" in
  *[!A-Za-z0-9_-]*)
    MSG="CargoMS: DB_PASSWORD in .env may only have letters, numbers, - and _ . Please change it and start again."
    echo "$MSG"
    # Also write it once into the database log, so "docker compose logs db" shows it.
    if [ ! -f /tmp/cargoms-password-warned ]; then
      psql -U postgres -d postgres -qc "DO \$\$ BEGIN RAISE WARNING '$MSG'; END \$\$;" > /dev/null 2>&1
      touch /tmp/cargoms-password-warned
    fi
    exit 1
    ;;
esac
echo "ALTER USER postgres PASSWORD :'pw';" | psql -U postgres -d postgres -q -v ON_ERROR_STOP=1 -v pw="$PW" > /dev/null || exit 1
touch "$DONE"
