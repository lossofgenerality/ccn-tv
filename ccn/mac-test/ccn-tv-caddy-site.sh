#!/usr/bin/env bash
# CCN TV · writes ~/.ccn-caddy/ccn-tv.caddy, the site that CCN Voices' Caddy imports.
# Updated 28 November 2026, 06:37 UTC. Sourced by ccn-tv-to-https.sh and ccn-tv-desk-install.sh,
# so that the site is written in one place only:
#
#   source ccn-tv-caddy-site.sh; write_ccn_tv_site tv.compclassnotes.com
#
# The site sends everything to PeerTube on 127.0.0.1:9000, except /desk/, the CCN TV
# Authoring Desk, served as static files from ~/.ccn-tv/desk when that folder exists.
# The Desk must be at the same address as PeerTube: PeerTube issues sign-in keys only
# to pages opened at its configured address.
#
# © Computational Classnotes · CC BY-NC-SA 4.0

write_ccn_tv_site () {
  local name="$1"
  local sites="$HOME/.ccn-caddy"
  local desk="${CCN_TV_HOME:-$HOME/.ccn-tv}/desk"
  mkdir -p "$sites"
  {
    printf '# CCN TV (PeerTube) behind Caddy · written by ccn-tv-caddy-site.sh, %s\n' "$(date -u '+%Y-%m-%d %H:%M UTC')"
    printf '# © Computational Classnotes · CC BY-NC-SA 4.0\n'
    printf '%s {\n' "$name"
    printf '\theader -Server\n'
    if [ -f "$desk/index.html" ]; then
      cat <<EOF
	# The CCN TV Authoring Desk
	redir /desk /desk/ 308
	handle_path /desk/* {
		root * "$desk"
		header {
			Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
			X-Content-Type-Options nosniff
			Referrer-Policy same-origin
			Cache-Control no-cache
		}
		file_server
	}
EOF
    fi
    printf '\thandle {\n\t\treverse_proxy 127.0.0.1:9000\n\t}\n}\n'
  } > "$sites/ccn-tv.caddy"
}
