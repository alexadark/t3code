#!/bin/sh
# Unattended fork upkeep, run by the LaunchAgent com.alexandra.t3code-fork-sync
# (fork/com.alexandra.t3code-fork-sync.plist). Runs fork/sync.sh only when the
# desktop app on the primary Mac has moved to a version not yet synced. On
# failure it leaves the checkout clean and notifies the primary Mac once per
# version. See fork/CONTEXT.md.
set -u

REPO="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)"
LOG_DIR="$HOME/logs"
LOG="$LOG_DIR/t3-fork-sync.log"
SYNCED="$LOG_DIR/t3-fork-sync.synced"   # last version synced successfully
FAILED="$LOG_DIR/t3-fork-sync.failed"   # last version that failed (notified once)
LOCK="$LOG_DIR/t3-fork-sync.lock"
ROLE="$HOME/.config/agent-machine/role.json"
BRANCH="custom"

mkdir -p "$LOG_DIR"
mkdir "$LOCK" 2>/dev/null || exit 0
trap 'rmdir "$LOCK"' EXIT INT TERM

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >>"$LOG"; }
PRIMARY="$(python3 -c "import json;print(json.load(open('$ROLE'))['primary_ssh_alias'])")"
notify() {
  ssh -o ConnectTimeout=8 -o BatchMode=yes "$PRIMARY" \
    "osascript -e 'display notification \"$1\" with title \"T3 Code fork\"'" >/dev/null 2>&1 || true
}

# Primary Mac asleep or offline: try again on the next run.
VERSION="$(ssh -o ConnectTimeout=8 -o BatchMode=yes "$PRIMARY" \
  'defaults read "/Applications/T3 Code (Beta).app/Contents/Info" CFBundleShortVersionString' 2>/dev/null)" || exit 0
[ -n "$VERSION" ] || exit 0
printf "%s %s\n" "$(date '+%Y-%m-%d %H:%M:%S')" "$VERSION" >"$LOG_DIR/t3-fork-sync.checked"
[ "$(cat "$SYNCED" 2>/dev/null)" = "$VERSION" ] && exit 0
[ "$(cat "$FAILED" 2>/dev/null)" = "$VERSION" ] && exit 0

cd "$REPO" || exit 1
if [ "$(git rev-parse --abbrev-ref HEAD)" != "$BRANCH" ] || [ -n "$(git status --porcelain)" ]; then
  log "skip $VERSION: checkout busy (not on $BRANCH or uncommitted changes)"
  exit 0
fi

log "sync -> $VERSION"
if "$REPO/fork/sync.sh" "$VERSION" >>"$LOG" 2>&1; then
  echo "$VERSION" >"$SYNCED"
  rm -f "$FAILED"
  log "done $VERSION"
  notify "Fork updated to $VERSION"
else
  [ -d "$(git rev-parse --git-path rebase-merge)" ] || [ -d "$(git rev-parse --git-path rebase-apply)" ] &&
    git rebase --abort >>"$LOG" 2>&1
  echo "$VERSION" >"$FAILED"
  log "FAILED $VERSION (checkout restored); see this log"
  notify "Fork update to $VERSION failed: ask your agent to run fork/sync.sh $VERSION"
fi
