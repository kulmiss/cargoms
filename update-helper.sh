#!/usr/bin/env bash
# The HELPER of the "Update now" button (menu: Update and backup).
#
# Why a helper? The website itself has no power over the server, and that is good: a person who breaks into the
# website can not take the server. The button only leaves a small note in control/in. This helper runs outside the
# website, reads the note, and knows only two jobs: "check" and "update". Both only take the code from your GitHub.
#
# Do this one time, in the cargoms folder (on the server, or in Ubuntu on Windows):
#   bash update-helper.sh install     starts the helper now, and each time the computer starts
#   bash update-helper.sh status      does it run?
#   bash update-helper.sh remove      takes it away. The button then says that the helper is missing.
{ # The whole file is in { }: an update changes this file while it runs.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
HERE="$PWD"
OUT=control/out
OWN=control/own
# One name for each folder, so a test copy on the same computer gets its own helper.
NAME="cargoms-update-$(printf '%s' "$HERE" | cksum | cut -d' ' -f1)"
UNIT="/etc/systemd/system/$NAME.service"
root() { if [ "$(id -u)" = 0 ]; then "$@"; else sudo "$@"; fi; }

need_systemd() {
  [ -d /run/systemd/system ] && return 0
  echo "This computer does not use systemd (the part of Linux that keeps programs running)."
  if grep -qi microsoft /proc/version 2>/dev/null; then
    echo "In Ubuntu on Windows, turn it on one time:"
    echo "  1. Run:  printf '[boot]\\nsystemd=true\\n' | sudo tee -a /etc/wsl.conf"
    echo "  2. In Windows PowerShell run:  wsl --shutdown"
    echo "  3. Open Docker Desktop and Ubuntu again, and run:  bash update-helper.sh install"
  fi
  exit 1
}

case "${1:-}" in
  install)
    need_systemd
    case "$HERE" in *[!A-Za-z0-9/._-]*) echo "The folder name may only have letters, numbers, - _ and . : $HERE"; exit 1;; esac
    # It works as the person who owns the folder, so git and the files stay right.
    WHO="$(stat -c %U .)"
    if [ "$WHO" != root ] && ! id -nG "$WHO" | tr ' ' '\n' | grep -qx docker; then
      echo "The user $WHO may not use Docker. Run this, then log out and in again:  sudo usermod -aG docker $WHO"; exit 1
    fi
    mkdir -p "$OUT" "$OWN" control/in
    root tee "$UNIT" > /dev/null <<UNIT_TEXT || exit 1
[Unit]
Description=CargoMS update helper ($HERE)
After=network-online.target docker.service

[Service]
User=$WHO
WorkingDirectory=$HERE
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin
ExecStart=/bin/bash $HERE/update-helper.sh run
Restart=always
RestartSec=3
# Stopping it during an update: the update goes back to the old version first.
KillMode=mixed
TimeoutStopSec=600

[Install]
WantedBy=multi-user.target
UNIT_TEXT
    root systemctl daemon-reload && root systemctl enable --quiet "$NAME" && root systemctl restart "$NAME" || exit 1
    echo "The helper runs. The button \"Update now\" works in a few seconds."
    exit 0;;
  status)
    systemctl status --no-pager "$NAME"; exit $?;;
  remove)
    root systemctl disable --now "$NAME"; root rm -f "$UNIT"; root systemctl daemon-reload
    rm -f "$OUT/alive"; echo "The helper is removed."; exit 0;;
  run) ;;
  *) echo "Use: bash update-helper.sh install   (or: status, remove)"; exit 1;;
esac

# ---------- The helper itself ----------
mkdir -p "$OUT" "$OWN" || exit 1
exec 8> "$OWN/helper-lock"
flock -n 8 || { echo "The helper runs already."; exit 1; }

# Docker Desktop keeps passwords in a Windows program that this helper can not call. We only need public images.
if grep -q '"credsStore"' "${DOCKER_CONFIG:-$HOME/.docker}/config.json" 2>/dev/null; then
  mkdir -p "$OWN/docker"
  echo '{}' > "$OWN/docker/config.json"
  [ -d "$HOME/.docker/cli-plugins" ] && ln -sfn "$HOME/.docker/cli-plugins" "$OWN/docker/cli-plugins"
  export DOCKER_CONFIG="$HERE/$OWN/docker"
fi

# "I am here", every 10 seconds, also during a long update. The screen shows the button only when this is fresh.
( while kill -0 $$ 2>/dev/null; do date +%s > "$OUT/alive.part" && mv "$OUT/alive.part" "$OUT/alive"; sleep 10; done ) 8>&- &
BEAT=$!
JOB=""
stop() { [ -n "$JOB" ] && { kill -TERM "$JOB" 2>/dev/null; wait "$JOB"; }; kill "$BEAT" 2>/dev/null; rm -f "$OUT/alive"; exit 0; }
trap stop TERM INT
do_job() { bash update.sh "$@" 8>&- > "$OWN/last-run.log" 2>&1 & JOB=$!; wait "$JOB"; JOB=""; }
do_check() { bash update.sh --check 8>&- > "$OWN/last-check.log" 2>&1 & JOB=$!; wait "$JOB"; JOB=""; }

# The power went out in the middle of an update: bring the old version back.
[ -f "$OWN/running" ] && do_job --recover

SELF="$(cksum < update-helper.sh)"
NEXT_CHECK=0
note() { sed -n "s/^$1=\\([0-9A-Za-z-]\\{1,64\\}\\)\$/\\1/p" <<< "$NOTE" | head -1; }
while true; do
  # The website can write this note. So it is only read as text: known words, letters and numbers. Never as a command.
  if [ -f control/in/request ] && [ ! -L control/in/request ]; then
    NOTE="$(head -c 500 control/in/request 2>/dev/null | tr -d '\0')"
    ID="$(note id)"
    if [ -n "$ID" ] && [ "$ID" != "$(cat "$OWN/last-id" 2>/dev/null)" ]; then
      echo "$ID" > "$OWN/last-id" # one press = one time, also after a restart
      case "$(note action)" in
        check) do_check;;
        update)
          VERSION="$(note version)"
          [[ "$VERSION" =~ ^[0-9a-f]{40}$ ]] && do_job --id "$ID" --to "$VERSION"
          ;;
      esac
    fi
  fi
  if [ "$(date +%s)" -ge "$NEXT_CHECK" ]; then
    do_check
    NEXT_CHECK=$(($(date +%s) + 21600)) # look for a new version every 6 hours
  fi
  # The update brought a new helper: end now, and the computer starts the new one.
  [ "$(cksum < update-helper.sh)" = "$SELF" ] || { kill "$BEAT" 2>/dev/null; exit 0; }
  sleep 2 & wait $!
done
}
