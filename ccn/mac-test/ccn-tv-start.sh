#!/usr/bin/env bash
# CCN TV · start the PeerTube test instance on the owner's Mac (tests only).
# Updated 27 November 2026, 22:10 UTC.
#
#   bash ccn/mac-test/ccn-tv-start.sh [public address] [admin email]
#
#   public address  the static IP (or name) viewers use; default 78.135.132.2
#   admin email     the instance administrator's address; asked for if absent
#
# Private settings are written once to ~/.ccn-tv/env (chmod 600), with a fresh
# database password, PeerTube secret and root password. Nothing secret is
# printed or kept in the repository.
#
# © Computational Classnotes · CC BY-NC-SA 4.0

set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export CCN_TV_HOME="${CCN_TV_HOME:-$HOME/.ccn-tv}"
ENV_FILE="$CCN_TV_HOME/env"
PUBLIC_ADDRESS="${1:-78.135.132.2}"
ADMIN_EMAIL="${2:-}"

say()  { printf '\033[1m%s\033[0m\n' "$*"; }
stop() { printf '\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }

# 1. Docker must be running.
command -v docker >/dev/null || stop "docker is not found. Open Docker.app and try again."
docker info >/dev/null 2>&1 || stop "Docker is not running. Open Docker.app, wait for it to start, and try again."
docker compose version >/dev/null 2>&1 || stop "docker compose is not available in this Docker installation."

# 2. The private settings file, made once.
mkdir -p "$CCN_TV_HOME"/docker-volume/{data,config,db,redis}
chmod 700 "$CCN_TV_HOME"
if [ ! -f "$ENV_FILE" ]; then
  if [ -z "$ADMIN_EMAIL" ]; then
    read -r -p "Administrator's email address for CCN TV: " ADMIN_EMAIL
  fi
  case "$ADMIN_EMAIL" in *@*.*) ;; *) stop "'$ADMIN_EMAIL' is not an email address." ;; esac
  rnd() { openssl rand -hex "$1"; }
  umask 077
  cat > "$ENV_FILE" <<EOF
# CCN TV test instance · private settings · made $(date -u '+%Y-%m-%d %H:%M UTC')
# Never copy this file into a repository, a chat or an email.
POSTGRES_USER=peertube
POSTGRES_PASSWORD=$(rnd 24)
POSTGRES_DB=peertube
PEERTUBE_DB_USERNAME=peertube
PEERTUBE_DB_PASSWORD=__SAME_AS_POSTGRES__
PEERTUBE_DB_SSL=false
PEERTUBE_DB_HOSTNAME=postgres
PEERTUBE_WEBSERVER_HOSTNAME=$PUBLIC_ADDRESS
PEERTUBE_WEBSERVER_PORT=9000
PEERTUBE_WEBSERVER_HTTPS=false
PEERTUBE_TRUST_PROXY=["127.0.0.1", "loopback", "172.16.0.0/12"]
PEERTUBE_SECRET=$(rnd 32)
PEERTUBE_ADMIN_EMAIL=$ADMIN_EMAIL
PEERTUBE_SIGNUP_ENABLED=false
PEERTUBE_LIVE_ENABLED=true
PEERTUBE_LIVE_ALLOW_REPLAY=true
PEERTUBE_LIVE_RTMP_ENABLED=true
PEERTUBE_LIVE_RTMP_PORT=1935
PEERTUBE_LIVE_RTMP_PUBLIC_HOSTNAME=$PUBLIC_ADDRESS
PT_INITIAL_ROOT_PASSWORD=$(rnd 12)
EOF
  # The database password appears twice; copy it without printing it.
  pw="$(grep '^POSTGRES_PASSWORD=' "$ENV_FILE" | cut -d= -f2-)"
  sed "s/__SAME_AS_POSTGRES__/$pw/" "$ENV_FILE" > "$ENV_FILE.new" && mv "$ENV_FILE.new" "$ENV_FILE"
  unset pw
  chmod 600 "$ENV_FILE"
  say "Private settings written to $ENV_FILE"
else
  say "Using the existing settings in $ENV_FILE"
  grep -q "^PEERTUBE_WEBSERVER_HOSTNAME=$PUBLIC_ADDRESS\$" "$ENV_FILE" || \
    stop "$ENV_FILE names another public address. Edit PEERTUBE_WEBSERVER_HOSTNAME there first."
fi

# 3. The two ports must be free (CCN Voices uses 80, 443, 3478 and 49160–49200).
for port in 9000 1935; do
  owner="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 {print $1}' | sort -u | tr '\n' ' ' || true)"
  case "$owner" in
    ""|com.docke*) ;;   # free, or already held by CCN TV's own containers
    *) stop "port $port is already in use by: $owner" ;;
  esac
done

# 4. Start, and wait until PeerTube answers.
say "Starting CCN TV (PeerTube v8.3.2, PostgreSQL 17, Redis 8)…"
docker compose -f "$HERE/docker-compose.yml" up -d
say "Waiting for PeerTube to answer on port 9000 (the first start takes a few minutes)…"
for i in $(seq 1 90); do
  if curl -fsS http://127.0.0.1:9000/api/v1/config >/dev/null 2>&1; then
    say "CCN TV is running."
    cat <<EOF

  On this Mac:      http://127.0.0.1:9000/
  From outside:     http://$PUBLIC_ADDRESS:9000/   (needs the router rules in the README)
  Sign in as:       root
  Root password:    in $ENV_FILE, the line PT_INITIAL_ROOT_PASSWORD
                    (change it after the first sign-in: My account, Settings)
  Live streams in:  rtmp://$PUBLIC_ADDRESS:1935/live   with the stream key of each live

  Logs:  docker compose -f "$HERE/docker-compose.yml" logs -f peertube
  Stop:  bash "$HERE/ccn-tv-stop.sh"
EOF
    exit 0
  fi
  sleep 5
done
stop "PeerTube did not answer within 7.5 minutes. See: docker compose -f \"$HERE/docker-compose.yml\" logs peertube"
