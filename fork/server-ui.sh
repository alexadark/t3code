#!/bin/sh
# Make the Mac mini's T3 Code server serve the fork's web build in place of its
# bundled client, for browsers and the iPhone home-screen app. See fork/CONTEXT.md.
#
#   fork/server-ui.sh            install apps/web/dist into the installed server version
#   fork/server-ui.sh restore    put the bundled client back
#
# The server reads these files on every request, so it is not restarted.
set -eu

REPO="$(CDPATH='' cd -- "$(dirname -- "$0")/.." && pwd)"
T3_HOME="$HOME/.t3code"
DIST="$REPO/apps/web/dist"

fail() { printf 'fork-server-ui: %s\n' "$*" >&2; exit 1; }

VERSION="$("$T3_HOME/bin/t3" --version 2>/dev/null | sed 's/^t3 v//')"
[ -n "$VERSION" ] || fail "could not read the server version"
CLIENT="$T3_HOME/runtime/versions/$VERSION/client"
BUNDLED="$CLIENT.bundled"
[ -f "$CLIENT/index.html" ] || fail "no client folder in $CLIENT"

# index.html goes last, so a page never points at files that are not there yet.
replace_client() {
  rsync -a --delete --exclude index.html "$1/" "$CLIENT/"
  rsync -a "$1/index.html" "$CLIENT/index.html"
}

if [ "${1:-}" = restore ]; then
  [ -d "$BUNDLED" ] || { echo "server $VERSION already serves its bundled client"; exit 0; }
  replace_client "$BUNDLED"
  rm -rf "$BUNDLED"
  echo "server $VERSION serves its bundled client again"
  exit 0
fi

[ -f "$DIST/index.html" ] || fail "no build in $DIST (run 'vp build' in apps/web)"
git -C "$REPO" merge-base --is-ancestor "v$VERSION" HEAD ||
  fail "this checkout is not based on v$VERSION, the server's version"
[ -d "$BUNDLED" ] || cp -Rc "$CLIENT" "$BUNDLED"
replace_client "$DIST"
echo "server $VERSION serves the fork build ($(git -C "$REPO" rev-parse --short HEAD))"
