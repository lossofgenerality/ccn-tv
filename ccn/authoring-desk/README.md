# CCN TV Authoring Desk

*Updated 28 November 2026, 06:37 UTC (build 2026.11.28-0637). Stage 1 of the proposal "CCN TV Authoring Desk: a proposal" (28 November 2026).*

1. **What it is.** A page at **https://tv.compclassnotes.com/desk/** for finishing videos that are already on CCN TV. It keeps no videos and no database of its own: every change goes through PeerTube's REST API, so PeerTube remains the one source of truth.

2. **What stage 1 does:**
   2.1. **Signing in** with the author's own CCN TV account (two-factor codes included). The key PeerTube returns is kept in the tab's session storage only and is forgotten when the tab closes; signing out revokes it.
   2.2. **The library:** the author's videos, filtered by channel, each marked with what is still to do (CCN's licence, chapters, captions).
   2.3. **The particulars:** title, description in Markdown with a live preview, tags, channel, privacy, category, language and licence. **Apply CCN's licence and credits** sets the licence to Attribution-NonCommercial-ShareAlike and appends the production credits and the copyright line once.
   2.4. **Chapters** on the video's sound wave: added at the playhead, dragged into place, or typed (h:mm:ss or m:ss); each starts at its own whole second.
   2.5. **The thumbnail,** taken from the frame on screen.
   2.6. **Captions** are listed; generating and correcting them is stage 2.
   2.7. **Review before saving:** every change is shown beside what CCN TV holds now, with a reminder about personal data when a video is to become public. Only then is anything sent.
   2.8. **The change log:** every save made from a browser, kept in that browser and downloadable as Markdown, to be kept on the drive.

3. **What it deliberately does not do:** delete anything (a chapter is taken out of the list, and the list is saved; captions and videos are never removed); set password protection (offered only where a video already has it); change PeerTube.

4. **Files:**
   4.1. `index.html`, `desk.css`, `desk.js` (the page), `api.js` (PeerTube's calls, checked against v8.3.2), `desk-config.js` (CCN's defaults, PeerTube's limits and the build number);
   4.2. `vendor/`: hls.js 1.7.4 (Apache 2.0), wavesurfer.js 7.12.12 with its Regions and Timeline plugins (BSD 3-Clause), markdown-it 14.3.3 (MIT), each with its licence;
   4.3. `ccn-tv-creature.svg`: the CCN TV mark.

5. **Placing it on the Mac:** `bash ccn/mac-test/ccn-tv-desk-install.sh`, then restart CCN Voices once (see `ccn/mac-test/README.md`, 10).

6. **Why it lives at the same address as PeerTube:** PeerTube issues its sign-in keys only to pages opened at its configured address, so the Desk is served by the same Caddy site, under `/desk/`, with its own content-security policy.

7. **Tests:** `ccn/authoring-desk-tests/` holds a stand-in for PeerTube and Caddy and an end-to-end test in headless Chrome (36 checks: sign-in, library, private and public playback, the sound wave, chapters, defaults, thumbnail, review, the exact calls sent to PeerTube, the change log, sign-out, no security-policy or script errors). Not yet tested against the real instance at tv.compclassnotes.com.

8. **Build number:** `APP_BUILD` in `desk-config.js`, the UTC time of the commit (`YYYY.MM.DD-HHMM`), shown in the footer; stamp it before each commit that changes the Desk.

---
© Computational Classnotes · CC BY-NC-SA 4.0
