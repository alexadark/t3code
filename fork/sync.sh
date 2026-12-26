#!/bin/sh
# Bring this fork, its web build, and the Mac mini server (version and served
# UI) in line with one T3 Code release. See fork/CONTEXT.md.
#
#   fork/sync.sh            use the version of the desktop app on the primary Mac
#   fork/sync.sh 0.1.18     use an exact release
#   CHECK=1 fork/sync.sh    also run `vp run check` before building
set -eu

REPO="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)"
ROLE="$HOME/.config/agent-machine/role.json"
PRIMARY="$(python3 -c "import json;print(json.load(open('$ROLE'))['primary_ssh_alias'])")"
T3_HOME="$HOME/.t3code"
FRONTEND_DIR="t3code-frontend/dist" # relative to the primary Mac's home
BRANCH="custom"
export PATH="$HOME/.local/share/vite-plus/bin:$PATH"
unset T3CODE_HOME

say() { printf '\n== %s\n' "$*"; }
fail() { printf 'fork-sync: %s\n' "$*" >&2; exit 1; }

VERSION="${1:-}"
if [ -z "$VERSION" ]; then
  VERSION="$(ssh -o ConnectTimeout=8 "$PRIMARY" \
    'defaults read "/Applications/T3 Code (Beta).app/Contents/Info" CFBundleShortVersionString' 2>/dev/null)" ||
    fail "could not read the desktop app version on $PRIMARY; pass a version"
fi
TAG="v$VERSION"

cd "$REPO"
say "Fork -> $TAG"
[ "$(git rev-parse --abbrev-ref HEAD)" = "$BRANCH" ] || fail "check out $BRANCH first"
[ -z "$(git status --porcelain)" ] || fail "commit or stash local changes first"
git remote get-url upstream >/dev/null 2>&1 ||
  git remote add upstream https://github.com/pingdotgg/t3code.git
git fetch upstream --tags --quiet
git rev-parse -q --verify "refs/tags/$TAG" >/dev/null ||
  fail "no upstream tag $TAG (local or preview build?)"
if git merge-base --is-ancestor "$TAG" HEAD; then
  echo "already based on $TAG"
else
  git rebase "$TAG" ||
    fail "rebase stopped on conflicts: resolve them (keep the fork's intent, adopt upstream's new APIs), run 'git rebase --continue', then rerun this script"
fi

say "Build"
vp i
[ "${CHECK:-0}" = 1 ] && vp run check
(cd apps/web && vp build)
[ -f apps/web/dist/index.html ] || fail "build produced no index.html"

say "Mac mini server -> $VERSION"
CURRENT="$("$T3_HOME/bin/t3" --version 2>/dev/null | sed 's/^t3 v//')"
if [ "$CURRENT" = "$VERSION" ]; then
  echo "server already on $VERSION"
else
  curl -fsSL https://t3.codes/install.sh |
    T3CODE_HOME="$T3_HOME" T3CODE_INSTALL_BIN_DIR="$T3_HOME/bin" T3CODE_VERSION="$VERSION" sh
  launchctl kickstart -k "gui/$(id -u)/com.alexandra.t3code"
fi

say "Mac mini server UI"
fork/server-ui.sh

say "Frontend -> $PRIMARY:~/$FRONTEND_DIR"
ssh "$PRIMARY" "mkdir -p '$FRONTEND_DIR'"
# index.html goes last: the desktop app reloads when it lands.
rsync -a --delete --exclude index.html apps/web/dist/ "$PRIMARY:$FRONTEND_DIR/"
rsync -a apps/web/dist/index.html "$PRIMARY:$FRONTEND_DIR/index.html"

say "Push"
git push --force-with-lease origin "$BRANCH"
echo "Done: fork, build and server are on $TAG."
