#!/usr/bin/env bash
# CCN TV · stop the PeerTube test instance on the owner's Mac.
# Updated 27 November 2026, 22:10 UTC.
# Stops the containers only; every video, account and setting in ~/.ccn-tv is kept.
#
# © Computational Classnotes · CC BY-NC-SA 4.0

set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export CCN_TV_HOME="${CCN_TV_HOME:-$HOME/.ccn-tv}"
docker compose -f "$HERE/docker-compose.yml" stop
echo "CCN TV is stopped. Its data remains in $CCN_TV_HOME."
