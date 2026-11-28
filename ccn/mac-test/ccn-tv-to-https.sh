#!/usr/bin/env bash
# CCN TV · move the test instance from http://78.135.132.2:9000 to
# https://tv.compclassnotes.com, served by the Caddy that CCN Voices runs.
# Updated 28 November 2026, 05:45 UTC. Run once, on the owner's Mac:
#
#   bash ccn-tv-to-https.sh [name]          name: default tv.compclassnotes.com
#
# What it does, in order:
#   1. keeps a copy of ~/.ccn-tv/env (env.before-https, chmod 600);
#   2. sets PeerTube's address to the name, on port 443 with HTTPS, live streams
#      to rtmp://<name>:1935/live, and trusts only the Mac's own proxy (Caddy);
#   3. writes ~/.ccn-caddy/ccn-tv.caddy, the site that Caddy imports;
#   4. restarts PeerTube, now on 127.0.0.1:9000 only, and runs PeerTube's own
#      update-host, which rewrites the addresses already stored (safe here:
#      CCN TV has never federated);
#   5. says how to restart CCN Voices so that its Caddy takes the new site.
# Nothing secret is printed.
#
# © Computational Classnotes · CC BY-NC-SA 4.0

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export CCN_TV_HOME="${CCN_TV_HOME:-$HOME/.ccn-tv}"
ENV_FILE="$CCN_TV_HOME/env"
NAME="${1:-tv.compclassnotes.com}"
CADDY_SITES="$HOME/.ccn-caddy"
COMPOSE=(docker compose -f "$HERE/docker-compose.yml")

say()  { printf '\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

docker info >/dev/null 2>&1 || stop "Docker is not running. Open Docker.app, wait for it to start, and try again."
[ -f "$ENV_FILE" ] || stop "$ENV_FILE is not there. Run ccn-tv-start.sh first."
case "$NAME" in *.*) ;; *) stop "'$NAME' is not a full name such as tv.compclassnotes.com." ;; esac

# 1. A copy of the settings as they were (made once; never overwritten).
if [ ! -f "$ENV_FILE.before-https" ]; then
  (umask 077; cp "$ENV_FILE" "$ENV_FILE.before-https")
  say "Settings kept as they were in $ENV_FILE.before-https"
fi

# 2. The new address. Each line is replaced, or added if absent.
set_line() {
  local key="$1" value="$2"
  { grep -v "^$key=" "$ENV_FILE" || true; printf '%s=%s\n' "$key" "$value"; } > "$ENV_FILE.new"
  chmod 600 "$ENV_FILE.new"; mv "$ENV_FILE.new" "$ENV_FILE"
}
set_line PEERTUBE_WEBSERVER_HOSTNAME "$NAME"
set_line PEERTUBE_WEBSERVER_PORT 443
set_line PEERTUBE_WEBSERVER_HTTPS true
set_line PEERTUBE_LIVE_RTMP_PUBLIC_HOSTNAME "$NAME"
# Caddy reaches PeerTube from the Mac through Docker's own private network.
set_line PEERTUBE_TRUST_PROXY '["loopback", "uniquelocal"]'
say "PeerTube's address set to https://$NAME/"

# 3. The site for Caddy. CCN Voices' Caddyfile imports ~/.ccn-caddy/*.caddy.
mkdir -p "$CADDY_SITES"
cat > "$CADDY_SITES/ccn-tv.caddy" <<EOF
# CCN TV (PeerTube) behind Caddy · written by ccn-tv-to-https.sh, $(date -u '+%Y-%m-%d %H:%M UTC')
# © Computational Classnotes · CC BY-NC-SA 4.0
$NAME {
	header -Server
	reverse_proxy 127.0.0.1:9000
}
EOF
say "Caddy site written: $CADDY_SITES/ccn-tv.caddy"

# 4. Restart PeerTube with the new settings, then rewrite the stored addresses.
say "Restarting PeerTube (port 9000 now on this Mac only)…"
"${COMPOSE[@]}" up -d --force-recreate peertube
for i in $(seq 1 60); do
  curl -fsS http://127.0.0.1:9000/api/v1/config >/dev/null 2>&1 && break
  [ "$i" = 60 ] && stop "PeerTube did not answer within 5 minutes. See: ${COMPOSE[*]} logs peertube"
  sleep 5
done
say "Rewriting the addresses PeerTube has stored (update-host)…"
"${COMPOSE[@]}" exec -T -u peertube peertube npm run update-host
"${COMPOSE[@]}" restart peertube >/dev/null

cat <<EOF

PeerTube is ready for https://$NAME/

Last step, for Caddy: restart CCN Voices in its own Terminal window
(Ctrl-C there, then run its start command again, as usual).
Its Caddy then serves https://$NAME/ as well, and fetches the certificate
from Let's Encrypt within a minute.

Then:
  Open:             https://$NAME/       (sign in again; the password is unchanged)
  Live streams in:  rtmp://$NAME:1935/live
  Router:           the rule for TCP 9000 is no longer needed; keep the one for 1935.
  The old settings: $ENV_FILE.before-https
EOF
