#!/usr/bin/env bash
# CCN TV · places the CCN TV Authoring Desk on the owner's Mac, at https://<name>/desk/.
# Updated 28 November 2026, 06:37 UTC. Run on the Mac, after ccn-tv-to-https.sh, and again
# after each update of the Desk:
#
#   bash ccn-tv-desk-install.sh
#
# What it does, in order:
#   1. copies the Desk (../authoring-desk beside this folder) into ~/.ccn-tv/desk,
#      off the external drive, so that the Desk works whether or not the drive is attached;
#      files are replaced, never deleted;
#   2. rewrites ~/.ccn-caddy/ccn-tv.caddy with the /desk/ rule (ccn-tv-caddy-site.sh);
#   3. checks the site file with Caddy, when Caddy is on the PATH;
#   4. says how to restart CCN Voices, so that its Caddy takes the new site.
# PeerTube itself is not touched. Nothing secret is read or printed.
#
# © Computational Classnotes · CC BY-NC-SA 4.0

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCE="$(cd "$HERE/../authoring-desk" 2>/dev/null && pwd || true)"
export CCN_TV_HOME="${CCN_TV_HOME:-$HOME/.ccn-tv}"
ENV_FILE="$CCN_TV_HOME/env"
DESK="$CCN_TV_HOME/desk"

say()  { printf '\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

[ -n "$SOURCE" ] && [ -f "$SOURCE/index.html" ] || stop "The Desk's files are not beside this folder (expected $HERE/../authoring-desk)."
[ -f "$ENV_FILE" ] || stop "$ENV_FILE is not there. Run ccn-tv-start.sh and ccn-tv-to-https.sh first."
NAME="$(grep '^PEERTUBE_WEBSERVER_HOSTNAME=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
HTTPS="$(grep '^PEERTUBE_WEBSERVER_HTTPS=' "$ENV_FILE" | tail -1 | cut -d= -f2-)"
case "$NAME" in *.*) ;; *) stop "CCN TV has no name yet ('$NAME'). Run ccn-tv-to-https.sh first." ;; esac
[ "$HTTPS" = "true" ] || stop "CCN TV is not yet on HTTPS. Run ccn-tv-to-https.sh first."

# 1. The Desk's files, copied over the old ones (nothing is deleted).
mkdir -p "$DESK"
cp -R "$SOURCE/." "$DESK/"
BUILD="$(sed -n "s/^export const APP_BUILD = '\(.*\)'.*/\1/p" "$DESK/desk-config.js")"
say "The Desk copied to $DESK (build $BUILD)"

# 2. The site for Caddy, now with /desk/.
# shellcheck source=ccn-tv-caddy-site.sh
source "$HERE/ccn-tv-caddy-site.sh"
write_ccn_tv_site "$NAME"
say "Caddy site rewritten: $HOME/.ccn-caddy/ccn-tv.caddy"

# 3. A check of the site file, if Caddy can be found.
if command -v caddy >/dev/null 2>&1; then
  TMP="$(mktemp -d)"
  printf 'import %s\n' "$HOME/.ccn-caddy/ccn-tv.caddy" > "$TMP/Caddyfile"
  if caddy validate --adapter caddyfile --config "$TMP/Caddyfile" >/dev/null 2>"$TMP/err"; then
    say "Caddy accepts the site file."
  else
    cat "$TMP/err" >&2
    stop "Caddy does not accept the site file; CCN Voices has not been touched. Send the lines above to Noor."
  fi
fi

cat <<EOF

The Desk is in place for https://$NAME/desk/

Last step, for Caddy: restart CCN Voices in its own Terminal window
(Ctrl-C there, then run its start command again, as usual).

Then open https://$NAME/desk/ and sign in with your CCN TV account.
EOF
