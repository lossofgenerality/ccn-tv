# CCN TV · PeerTube test instance on the owner's Mac

*Updated 28 November 2026, 06:37 UTC. For tests only, never for production.*

1. **What it is.** PeerTube v8.3.2, the copy of upstream kept at the root of GitHub ccn-tv, run on the owner's Mac in Docker Desktop. It uses the official images (`chocobozzz/peertube:v8.3.2`, `postgres:17-alpine`, `redis:8-alpine`), which run natively on Apple silicon, and is reached on the fibre's static IP, 78.135.132.2.

2. **How it differs from PeerTube's own Docker set-up** (`support/docker/production/`):
   2.1. there is no nginx, certbot or postfix: PeerTube answers directly on port 9000, over plain HTTP;
   2.2. live streaming is switched on, with replays, and takes RTMP on port 1935;
   2.3. sign-ups are closed: only accounts made by the administrator exist;
   2.4. no email is sent;
   2.5. everything it keeps (videos, database, settings) lives in `~/.ccn-tv/` on the Mac, outside the repository.

3. **Starting it.** Open Docker.app and wait until it is running. Then, in Terminal, from the repository's folder, run:

   ```
   bash ccn/mac-test/ccn-tv-start.sh 78.135.132.2 <administrator's email>
   ```

   3.1. On the first run it writes `~/.ccn-tv/env` (`chmod 600`), with a fresh database password, PeerTube secret and root password. Nothing secret is printed, and nothing secret goes into the repository.
   3.2. It checks that ports 9000 and 1935 are free. CCN Voices uses 80, 443, 3478 and 49160–49200, so there is no clash.
   3.3. The first start downloads the three images, which takes some minutes.
   3.4. Sign in at http://127.0.0.1:9000/ as `root`, with the password on the line `PT_INITIAL_ROOT_PASSWORD` in `~/.ccn-tv/env`, and change it at once.

4. **Stopping it.** `bash ccn/mac-test/ccn-tv-stop.sh` stops the containers and keeps all the data.

5. **Reaching it from outside.** This step is for the owner alone, signed in to the router, and done only when a test is about to begin (`projects/cc-voices.md`, "Particular care"). On the Zyxel DX3301-T0, under Network Setting, NAT, Port Forwarding, add two rules to the Mac (192.168.1.171):
   5.1. TCP 9000, for the pages and for playback;
   5.2. TCP 1935, for live streams coming in.

   Then the instance is at http://78.135.132.2:9000/. Remove both rules when the test is over.

6. **A live test.**
   6.1. Signed in, choose Publish, then Go live, and create a live: PeerTube shows its RTMP address, `rtmp://78.135.132.2:1935/live`, and a stream key.
   6.2. In OBS Studio, under Settings, Stream, choose Custom, and enter that address and key. Then Start Streaming.
   6.3. Watch the live's page from a second device, preferably on mobile data, to test the static IP from outside.

7. **Limits of a test like this.**
   7.1. **Plain HTTP:** passwords and streams cross the network unencrypted. Use test accounts and test material only.
   7.2. **No federation:** other PeerTube instances will not follow an instance with no domain name and no HTTPS.
   7.3. **From inside the office,** the static IP works only if the router sends local traffic back in (NAT loopback). If it does not, use http://127.0.0.1:9000/ on the Mac, or test from mobile data.
   7.4. **Exposure:** while the two router rules are in place, PeerTube on the Mac is open to the Internet.
   7.5. **The way on, after the tests:** a name such as a subdomain of compclassnotes.com, HTTPS through Caddy (as for CCN Voices) or PeerTube's own nginx, and email.

8. **Licence.** PeerTube is © Framasoft and its contributors, under the GNU AGPL v3 (`LICENSE` at the repository root). Anyone who uses a modified PeerTube over a network must be offered its source. The CCN files in this folder are under CC BY-NC-SA 4.0.

9. **Moving to https://tv.compclassnotes.com** (28 November 2026). Wayne added the name (an A record to 78.135.132.2). Run `bash ccn/mac-test/ccn-tv-to-https.sh` once.
   9.1. It keeps a copy of the settings (`~/.ccn-tv/env.before-https`).
   9.2. It sets PeerTube's address to the name, on port 443 with HTTPS, and live streams to `rtmp://tv.compclassnotes.com:1935/live`.
   9.3. It writes `~/.ccn-caddy/ccn-tv.caddy`, the site that CCN Voices' Caddy imports, so that one Caddy serves both sites on ports 80 and 443.
   9.4. It restarts PeerTube on 127.0.0.1:9000 only, and runs PeerTube's own `update-host`.
   9.5. Then restart CCN Voices once: its Caddy takes the new site and fetches the certificate. After that, the router rule for TCP 9000 is no longer needed.

10. **The CCN TV Authoring Desk** (28 November 2026), at https://tv.compclassnotes.com/desk/ (`ccn/authoring-desk/README.md`). After step 9, run once, and again after each update of the Desk:

    ```
    bash ccn/mac-test/ccn-tv-desk-install.sh
    ```

    10.1. It copies the Desk into `~/.ccn-tv/desk`, off the external drive, replacing older files and deleting none.
    10.2. It rewrites `~/.ccn-caddy/ccn-tv.caddy` with a `/desk/` rule beside PeerTube's, through `ccn-tv-caddy-site.sh`, which `ccn-tv-to-https.sh` now uses too, so that the rule is never lost.
    10.3. It checks the site file with Caddy, if Caddy is on the PATH.
    10.4. Then restart CCN Voices once, so that its Caddy takes the new site. PeerTube itself is not touched.

---
© Computational Classnotes · CC BY-NC-SA 4.0
