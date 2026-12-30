#!/usr/bin/env bash
# SAFE UPDATE of CargoMS: the code AND the database. For a server, and for a computer with Ubuntu (WSL).
# The button "Update now" (menu: Update and backup) runs this file too. By hand, in the cargoms folder:
#   bash update.sh            update to the newest version on GitHub
#   bash update.sh --check    only look if there is a new version. Nothing changes.
#   bash update.sh --recover  an update was cut off (the power went out): go back to the old version
#
# What it does:
#   1. gets the newest code from GitHub (only downloads it)
#   2. makes a full backup. No backup = no update.
#   3. builds the new version, while everybody still works in the old one
#   4. closes the system for a short time (nobody can save) and makes one more copy of the database
#   5. starts the new version. It changes the database by itself (prisma/migrations)
#   6. tests it, and opens the system again
# Does something go wrong? The old code comes back, and the old database too, if the new version was started.
# Nothing is lost: nobody could save while the system was closed.
#
# control/out/  what the app may read: the status, and the file "closed" while nobody may save
# control/own/  only for this script. The app cannot see it.
{ # The whole file is in { }: "git" changes this file while it runs, and bash must not read the rest from the new one.
set -uo pipefail
cd "$(dirname "$0")" || exit 1
export GIT_TERMINAL_PROMPT=0 # never wait for a password that nobody can type
# Nothing here reads the keyboard. Without this line, an update by hand in a terminal hangs at "Testing the new version":
# "timeout" runs docker in the background, and Linux stops a background program that reads the keyboard.
exec < /dev/null

BRANCH="${UPDATE_BRANCH:-main}"
WAIT="${UPDATE_WAIT:-900}"     # seconds the new version may take to start (big database changes need time)
MIN_GB="${UPDATE_MIN_GB:-5}"   # free disk space that an update needs
OUT=control/out
OWN=control/own
JOURNAL="$OWN/running"         # is there while an update runs. Still there after a restart = the update was cut off.
DUMPS=before-update            # inside backups/: the copy of the database from the moment the system closed
ID="" WANT="" DO=update
while [ $# -gt 0 ]; do
  case "$1" in
    --check) DO=check;;
    --recover) DO=recover;;
    --to) WANT="${2:-}"; shift;;   # the version that the super admin saw on the screen
    --id) ID="${2:-}"; shift;;     # the number of the button press
    *) echo "Unknown word: $1"; exit 1;;
  esac
  shift
done
case "$WANT" in *[!0-9a-f]*) echo "Bad version."; exit 1;; esac
mkdir -p "$OUT" "$OWN" || { echo "The folder 'control' can not be written. Who owns it? Try: sudo chown -R \$(whoami) control"; exit 1; }

# One at a time. (The lock goes away by itself when this script ends, also after a crash.)
exec 9> "$OWN/lock"
flock -n 9 || { echo "Another update is running now. Please wait."; exit 1; }

# ---------- What the screen shows ----------
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
write() { cat > "$OUT/$1.part" && mv "$OUT/$1.part" "$OUT/$1"; } # the app never reads half a file
STARTED="$(now)" FROM="" TO=""
status() { # status state step message
  printf 'id=%s\nstate=%s\nstep=%s\nmessage=%s\nfrom=%s\nto=%s\nstartedAt=%s\nat=%s\n' \
    "$ID" "$1" "$2" "$3" "$FROM" "$TO" "$STARTED" "$(now)" | write status
  echo "[$(date +%H:%M:%S)] $3"
}
remember() { # one line for the list "Last updates"
  { printf '%s\t%s\t%s\t%s\n' "$(now)" "$1" "$FROM" "$TO"; head -9 "$OUT/history" 2>/dev/null; } | write history
}
close_system() { now | write closed; }
open_system() { rm -f "$OUT/closed"; }

# ---------- Docker ----------
# The same compose files and name as the running system: a server has one file more (Caddy, https) than a computer.
FILES="" PROJECT=""
RUNNING_APP="$(docker ps -aq --filter "label=com.docker.compose.service=app" --filter "label=com.docker.compose.project.working_dir=$PWD" 2>/dev/null | head -1)"
if [ -n "$RUNNING_APP" ]; then
  FILES="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$RUNNING_APP")"
  PROJECT="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$RUNNING_APP")"
elif grep -Eq '^DOMAIN="?[A-Za-z0-9]' .env 2>/dev/null; then
  FILES="docker-compose.yml,docker-compose.server.yml"
else
  FILES="docker-compose.yml"
fi
C=(docker compose)
[ -n "$PROJECT" ] && C+=(-p "$PROJECT")
IFS=, read -ra LIST <<< "$FILES"
for F in "${LIST[@]}"; do C+=(-f "$F"); done

app_works() { # the app answers, the database answers, and a real page opens
  timeout 30 "${C[@]}" exec -T app node -e "
    const get = (p) => fetch('http://localhost:3000' + p, { redirect: 'manual' });
    Promise.all([get('/api/health').then((r) => r.ok), get('/login').then(async (r) => r.status < 400 && (r.status >= 300 || /<html/i.test(await r.text())))])
      .then((a) => process.exit(a.every(Boolean) ? 0 : 1)).catch(() => process.exit(1))" > /dev/null 2>&1
}
wait_for_app() {
  local end=$((SECONDS + WAIT)) box
  while [ $SECONDS -lt $end ]; do
    app_works && return 0
    box="$("${C[@]}" ps -aq app 2>/dev/null | head -1)"
    # It crashed and was started again 3 times: it will not get better.
    [ -n "$box" ] && [ "$(docker inspect -f '{{.RestartCount}}' "$box" 2>/dev/null || echo 0)" -ge 3 ] && return 1
    sleep 2
  done
  return 1
}
dump_names() { sed -n 's/.*"files":"\([^"]*\)".*/\1/p' "backups/$DUMPS/last-backup.json" 2>/dev/null; }

# ---------- Look for a new version ----------
version_info() { # writes the version here, the newest one on GitHub, and what is new
  local here newest problem="${1:-}"
  here="$(git rev-parse HEAD 2>/dev/null)"
  newest="$(git rev-parse -q --verify "refs/remotes/origin/$BRANCH" 2>/dev/null || echo "$here")"
  # Nothing to get when the newest version is already inside this one.
  git merge-base --is-ancestor "$newest" "$here" 2>/dev/null && newest="$here"
  printf 'current=%s\ncurrentDate=%s\nnewest=%s\nnewestDate=%s\ncheckedAt=%s\nproblem=%s\n' \
    "$here" "$(git log -1 --format=%cI "$here" 2>/dev/null)" "$newest" "$(git log -1 --format=%cI "$newest" 2>/dev/null)" "$(now)" "$problem" | write version
  # One line for each merged pull request: its title is the second part of the merge message.
  git log --first-parent -30 --format='%H%x09%cI%x09%s%x09%b%x1e' "$here..$newest" 2>/dev/null | tr '\n' ' ' | tr '\036' '\n' \
    | sed 's/^ *//' | awk -F'\t' 'NF>=3 { t=$3; if (t ~ /^Merge pull request/ && $4 != "") t=$4; gsub(/ +$/,"",t); print $1 "\t" $2 "\t" substr(t,1,200) }' | write news
}
get_news() {
  timeout 180 git fetch --quiet origin "+refs/heads/$BRANCH:refs/remotes/origin/$BRANCH" 9>&-
}

if [ "$DO" = check ]; then
  if get_news; then version_info; echo "Checked."; exit 0; fi
  version_info "GitHub did not answer. Is the internet working?"
  echo "GitHub did not answer."; exit 1
fi

# ---------- Go back ----------
OLD=""
back_images() { # the image names point to the old version again
  local i
  for i in cargoms-app cargoms-backup; do
    docker image inspect "$i:before-update" > /dev/null 2>&1 && docker tag "$i:before-update" "$i:latest"
  done
}
stuck() {
  status stuck back "$1"
  remember stuck
  echo "The system stays closed, so nobody saves on wrong data. The copies are in backups/ and backups/$DUMPS/."
  exit 1
}
# Starts boxes, and tries 3 times. A power cut can leave a half-made box. Docker first cleans it up, and says
# "removal is already in progress". The next try works.
start_boxes() {
  local n
  for n in 1 2 3; do
    "${C[@]}" up -d --no-build "$@" && return 0
    sleep 3
  done
  return 1
}
go_back() { # go_back "why"
  local why="$1" stage first f
  stage="$(sed -n 's/^stage=//p' "$JOURNAL")"
  first="$(sed -n 's/^first=//p' "$JOURNAL")"
  status working back "$why Going back to the old version..."
  # --keep: files that someone changed on this computer stay as they are
  git reset --quiet --keep "$OLD" || stuck "$why The old code could not come back. Please call your IT person."
  back_images
  # The very first start has no copy of a database. A copy in that folder is then from an older time: never use it.
  if [ "$stage" = started ] && [ -z "$first" ]; then
    "${C[@]}" stop app demo > /dev/null 2>&1
    start_boxes db || stuck "$why The database does not start. Please call your IT person."
    for _ in $(seq 1 60); do "${C[@]}" exec -T db pg_isready -U postgres -q && break; sleep 1; done
    [ -n "$(dump_names)" ] || stuck "$why The copy of the database is not there. Please call your IT person."
    for f in $(dump_names); do
      "${C[@]}" run --rm --no-deps -T --entrypoint sh -e "BACKUP_DIR=/backups/$DUMPS" backup /restore.sh "$f" < /dev/null \
        || stuck "$why The old database could not be put back. Please call your IT person."
    done
  fi
  if [ "$stage" != open ]; then
    start_boxes || stuck "$why The old version does not start. Please call your IT person."
    start_boxes --force-recreate --no-deps "${WITH_FILES[@]}" > /dev/null 2>&1
    wait_for_app || stuck "$why The old version does not answer. Please call your IT person."
  fi
  open_system
  version_info
  status failed back "$why The old version is back. No data is lost."
  remember failed
  rm -f "$JOURNAL"
  exit 1
}
# Boxes that read files of this folder. Docker does not see that such a file changed, so they are always made again.
WITH_FILES=(backup)
case "$FILES" in *docker-compose.server.yml*) WITH_FILES+=(caddy);; esac

if [ "$DO" = recover ]; then
  [ -f "$JOURNAL" ] || { echo "No update was cut off. Nothing to do."; exit 0; }
  OLD="$(sed -n 's/^old=//p' "$JOURNAL")"; FROM="$OLD"; TO="$(sed -n 's/^new=//p' "$JOURNAL")"; ID="$(sed -n 's/^id=//p' "$JOURNAL")"
  go_back "The update was cut off."
fi
[ -f "$JOURNAL" ] && { echo "The last update was cut off. First run: bash update.sh --recover"; exit 1; }

# ---------- Update ----------
no() { status failed "$1" "$2 Nothing was changed."; remember failed; exit 1; }
stop_early() { trap - INT TERM; if [ -f "$JOURNAL" ]; then go_back "The update was stopped."; else no check "The update was stopped."; fi; }
trap stop_early INT TERM

FROM="$(git rev-parse HEAD 2>/dev/null)" || no check "This folder has no git history, so it can not be updated."
OLD="$FROM"
status working check "Getting the newest code..."
docker info > /dev/null 2>&1 || no check "Docker is not running."
get_news || { version_info "GitHub did not answer. Is the internet working?"; no check "GitHub did not answer. Is the internet working?"; }
TO="$(git rev-parse "refs/remotes/origin/$BRANCH")"
if [ -n "$WANT" ]; then
  git merge-base --is-ancestor "$WANT" "$TO" 2>/dev/null || no check "This version is not on GitHub any more. Look for a new version again."
  TO="$(git rev-parse "$WANT")"
fi
version_info
if git merge-base --is-ancestor "$TO" "$OLD"; then
  TO="$OLD"; status done check "You have the newest version already."; exit 0
fi
git merge-base --is-ancestor "$OLD" "$TO" || no check "The code on this computer was changed by hand, so it does not fit the new version."
FREE_GB=$(($(df -Pk . | awk 'NR==2 {print $4}') / 1048576))
[ "$FREE_GB" -ge "$MIN_GB" ] || no check "The disk is almost full (${FREE_GB} GB free). An update needs ${MIN_GB} GB."

# Is there a database? Not only the box is looked at: "stop.bat" removes the box, but the data stays (in a "volume").
# Before, an update after stop.bat took this for the very first start, and made no backup at all.
has_data() {
  local name
  [ -n "$("${C[@]}" ps -aq db 2>/dev/null)" ] && return 0
  name="$("${C[@]}" config 2>/dev/null | sed -n 's/^name: *//p' | head -1 | tr -d "\"'")"
  # When we can not find out: do the safe thing, a backup.
  [ -n "$name" ] || return 0
  docker volume inspect "${name}_dbdata" > /dev/null 2>&1
}
FIRST=1 # the very first start: there is no database yet, so there is nothing to copy
has_data && FIRST=""
if [ -z "$FIRST" ]; then
  status working backup "Making a full backup. You can keep working."
  "${C[@]}" up -d --no-build --no-recreate db > /dev/null 2>&1
  # A database that was off needs a moment to start.
  for _ in $(seq 1 60); do "${C[@]}" exec -T db pg_isready -U postgres -q > /dev/null 2>&1 && break; sleep 1; done
  rm -f "$OWN/backup-log"
  if ! "${C[@]}" run --rm --no-deps -T --entrypoint sh -e ONCE=1 backup /backup.sh < /dev/null > "$OWN/backup-log" 2>&1 \
    || grep -q 'BACKUP FAILED' "$OWN/backup-log" || ! grep -q 'Backup done' "$OWN/backup-log" \
    || ! grep -q '"ok":true' backups/last-backup.json; then
    tail -5 "$OWN/backup-log"
    no backup "The backup did not work."
  fi
fi

status working build "Building the new version. This takes some minutes. You can keep working."
for I in cargoms-app cargoms-backup; do
  OLDER="$(docker image inspect -f '{{.Id}}' "$I:before-update" 2>/dev/null)"
  docker image inspect "$I:latest" > /dev/null 2>&1 && docker tag "$I:latest" "$I:before-update"
  # The version before the last one is not needed any more. (Docker refuses if something still uses it.)
  [ -n "$OLDER" ] && [ "$OLDER" != "$(docker image inspect -f '{{.Id}}' "$I:before-update" 2>/dev/null)" ] && docker rmi "$OLDER" > /dev/null 2>&1
done
journal() { printf 'stage=%s\nold=%s\nnew=%s\nid=%s\nfirst=%s\n' "$1" "$OLD" "$TO" "$ID" "$FIRST" > "$JOURNAL.part" && mv "$JOURNAL.part" "$JOURNAL" && sync "$JOURNAL"; }
journal open
git merge --quiet --ff-only "$TO" 9>&- || go_back "The new code could not be put in place. Files were changed by hand on this computer."
"${C[@]}" config --quiet || go_back "The new version has a mistake in its Docker settings."
"${C[@]}" build app backup 9>&- || go_back "The new version could not be built."

if [ -z "$FIRST" ]; then
  status working close "Closing the system for a short time..."
  journal closed
  close_system
  sleep "${UPDATE_CLOSE_WAIT:-10}" # a save that has just started may finish, and open screens get to know it
  "${C[@]}" stop app demo || go_back "The old version could not be stopped."
  status working copy "Making a copy of the database..."
  mkdir -p "backups/$DUMPS" 2>/dev/null
  # Only the databases, into their own folder. The photos are in the full backup, and an update does not touch them.
  "${C[@]}" run --rm --no-deps -T --entrypoint sh -e ONCE=1 -e "BACKUP_DIR=/backups/$DUMPS" -e UPLOADS_DIRS=/none -e COPY_TO_FOLDER= -e COPY_BUCKET= \
    -e KEEP_DAYS=3 backup -c 'rm -f "$BACKUP_DIR/last-backup.json"; exec sh /backup.sh' < /dev/null
  grep -q '"ok":true' "backups/$DUMPS/last-backup.json" 2>/dev/null || go_back "The copy of the database did not work."
fi

status working start "Starting the new version. The database is changed too, if needed..."
journal started
"${C[@]}" up -d --no-build || go_back "The new version did not start."
"${C[@]}" up -d --no-build --force-recreate --no-deps "${WITH_FILES[@]}" || go_back "The new version did not start."
status working test "Testing the new version..."
wait_for_app || { "${C[@]}" logs --tail 40 app > "$OWN/failed-app.log" 2>&1; go_back "The new version does not work."; }

open_system
rm -f "$JOURNAL"
version_info
status done test "The update is done. The new version works."
remember done
exit 0
}
