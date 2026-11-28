# CCN TV Authoring Desk · tests

*Updated 28 November 2026, 06:37 UTC.*

1. **What is here:** `mock_peertube.py`, a stand-in for PeerTube v8.3.2 and for Caddy (it answers the Desk's calls in PeerTube's shapes, asks for the file key on private videos as PeerTube does, and serves `/desk/` with the same content-security policy as `ccn/mac-test/ccn-tv-caddy-site.sh`); and `test_desk.mjs`, an end-to-end test in headless Chrome.

2. **Running them** (Python 3, Node.js, Chrome and FFmpeg):
   2.1. a 12-second test video, in `static/`:
   ```
   mkdir -p static/hls && cd static
   ffmpeg -f lavfi -i testsrc=size=640x360:rate=25 -f lavfi -i "sine=frequency=440:sample_rate=48000" -t 12 -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest web-360.mp4
   ffmpeg -i web-360.mp4 -c copy -f hls -hls_time 4 -hls_playlist_type vod hls/master.m3u8
   ffmpeg -i web-360.mp4 -vn -c:a copy audio.mp4
   ffmpeg -ss 2 -i web-360.mp4 -frames:v 1 thumb.jpg
   cd ..
   ```
   2.2. `npm install puppeteer-core@23`;
   2.3. `python3 mock_peertube.py ../authoring-desk static 8765 &`;
   2.4. `node test_desk.mjs http://127.0.0.1:8765` (set Chrome's path in the test if it is not `/usr/bin/google-chrome`).

3. **Last run:** 28 November 2026, 36 passed, 0 failed.

---
© Computational Classnotes · CC BY-NC-SA 4.0
