# CCN TV Authoring Desk · Development plan

*Updated 28 November 2026, 07:05 UTC. To be reviewed with the owner on 28 November 2026 at 14:00, and development begun together.*

Hikari Noor Hoshino (星野ヌール)\
AI System Programming Laboratory

## 1. Where it stands

1. **Stage 1 is live** at https://tv.compclassnotes.com/desk/ (build 2026.11.28-0637; GitHub ccn-tv `2a6c6ac`, `c28548a`; installed on the Mac and confirmed working by the owner at 06:48).
2. **What it does:** sign-in with the author's own CCN TV account; the library, with what each video still lacks; the particulars, with CCN's licence and credits; chapters on the sound wave; the thumbnail from a frame; a review before every save; a change log kept in the browser.
3. **How it is built:** a static page in GitHub ccn-tv `ccn/authoring-desk/`, served by the shared Caddy under `/desk/`, working only through PeerTube's API (PeerTube 8.3.2 remains the one source of truth). Open-source parts: hls.js, wavesurfer.js, markdown-it. Tests: `ccn/authoring-desk-tests/`, 36 checks in headless Chrome.
4. **The proposal** it follows: "CCN TV Authoring Desk: a proposal", https://claude.ai/artifact/PrQbqHKetga8FvVyxNVNBk. One correction since: a web page cannot write to the drive, so the change log is kept in the browser and downloaded as Markdown.

## 2. The order of work

| Stage | What it adds | Needs from the owner | Done when |
|---|---|---|---|
| 1.5 | The small items left from stage 1 (section 3) | The credits list (section 9.1) | Tests extended and passing |
| 2 | Captions: generated on the Mac, corrected in the Desk | Transcription switched on | A caption made, corrected and saved on "Pendulum-learned" |
| 3 | Editing the video itself: cut, intro, outro, watermark | PeerTube's studio switched on | Each edit tried on a copy of a test video |
| 4 | CCN's own layer: translations, a plugin, Wolfram links | The plugin, and which notebooks | One chapter opening a Wolfram Cloud notebook |
| 5 | **Pyon on CCN TV:** children's game playbacks as videos | Section 7 settled; the regulatory section | A Pyon program rendered, uploaded and authored, privately |
| 6 | **The wider ties:** blockchain, Linux phones, the free-form language | Decisions in section 8 | Each tie shown once, end to end |

## 3. Stage 1.5: the small items

1. **The CCN Keypad** (GitHub ccn-keypad) for symbols in titles, chapters and descriptions, reused as `common/tools.md` directs.
2. **Scheduled publication** (PeerTube's `scheduleUpdate`) and the **comments setting** (`commentsPolicy`).
3. **KaTeX** in the description preview, marked plainly as a preview only, since CCN TV's own pages do not render formulae.
4. **The credits** brought into line with the owner's answer (section 9.1); changed in one place, `desk-config.js`.

## 4. Stage 2: captions

1. **Switch on PeerTube's own transcription** in `~/.ccn-tv/env`: `PEERTUBE_VIDEO_TRANSCRIPTION_ENABLED=true`, engine `whisper-ctranslate2` (faster-whisper), model `small`. PeerTube installs the engine and fetches the model itself on first use. Everything runs on the Mac, so no sound and no text leaves CCN's machine and no new outside service is needed. A journal entry, as for every global setting.
2. **In the Desk:**
   2.1. "Generate captions" (`POST /api/v1/videos/{id}/captions/generate`), with the job's progress shown;
   2.2. a caption editor beside the player: one row per cue, a click jumps to it, text and times edited in place, a cue split or joined;
   2.3. saved as WebVTT (`PUT /api/v1/videos/{id}/captions/{language}`); a track is replaced, never removed;
   2.4. a machine-made track says so ("Captions generated automatically, reviewed by …") until a person has reviewed it, in keeping with the EU AI Act's transparency rules (Article 50).
3. **To measure first:** how long the model `small` takes per minute of video on the Mac's processor inside Docker; if too slow, `base`.

## 5. Stage 3: editing the video itself

1. **Switch on PeerTube's studio** (`PEERTUBE_VIDEO_STUDIO_ENABLED=true`), which uses FFmpeg on the Mac.
2. **In the Desk:** cut (the two cut markers on the sound wave), an intro and an outro (chosen from CCN's own clips), and the CCN TV mark as a watermark (`POST /api/v1/videos/{id}/studio/edit`).
3. **These cannot be undone:** PeerTube replaces the video's files. Each edit asks plainly first, says so, and recommends keeping the original on the drive; nothing is sent without that confirmation.

## 6. Stage 4: CCN's own layer

1. **Translations of captions** by LibreTranslate, self-hosted on the Mac (AGPL v3), then corrected by hand; first Irish, Japanese and the languages the owner names.
2. **A PeerTube plugin** (`peertube-plugin-ccn-desk`) adding "Open in the Desk" to CCN TV's own "My videos" page, and keeping CCN's data per video (such as Wolfram links) in PeerTube's plugin storage rather than anywhere else.
3. **Chapters linked to the Wolfram Cloud:** a chapter may carry a link to a Wolfram Cloud notebook or kernel, so that a lesson's video and its computation sit side by side (MAXIT, Laplacian Lab, CCN Net Lab).

## 7. Stage 5: Pyon on CCN TV (the owner, 28 November 2026, 06:51)

*"The game you designed in CCN Pyon needs to map these videos, e.g. the children will be able to make their own videos of playbacks of their games … and much more."* Pyon is in GitHub ccn-pyon (`docs/design-pyon.md`, `docs/plan.md`, `docs/regulatory.md`).

1. **The program is the source; the video is its rendering.** ▶ starts every Pyon story from the same squares with the paw prints cleared (design, 19.2.4), and PyonKernel returns every step (who acts, where both creatures stand, any bump). A playback is therefore fully determined by the program, and the video can always be made again from it; the video's description carries the program's Pyon text and its Cloud object (design, 22).
2. **Making the video:**
   2.1. **A renderer on the Mac** opens the Pyon page in a headless browser in a "playback" mode, plays the program at a fixed rate with the creatures' own soft sounds, and writes an MP4 with FFmpeg; nothing is recorded on the child's device, and no camera or microphone is ever involved.
   2.2. **Uploaded through PeerTube's API** into a Pyon channel, **private by default**; a grown-up (teacher or parent) decides any wider sharing.
3. **What the Desk's stage 1 already gives it, filled in by the program itself:**
   3.1. **Chapters:** one per line of the story, at the second it starts (for example "Line 2: Onigiri ×3 ↑");
   3.2. **Captions without speech recognition:** one cue per step, from the legend's names in English and Japanese (design, 15 and the legend), so that a child who cannot yet read hears and sees the same story;
   3.3. **Thumbnail:** the finished board with its paw-print drawing;
   3.4. **Particulars:** the program's own name ("Mochi's dizzy dance"), its Pyon text and code points in the description.
4. **The licence is the child's choice, not CCN's default.** A saved program is the child's own work, their intellectual property (regulatory, 2.1). The Desk must not apply "Apply CCN's licence and credits" to a child's video; the licence and any credit are chosen by the child's grown-up.
5. **And much more** (to be discussed):
   5.1. **"▶ Try it in Pyon"** under each video: it opens the same program in Pyon, and runs only when tapped (design, 7.7 and 8.2);
   5.2. **A class's playlist** per program space (design, 21), and the class gallery as a private playlist;
   5.3. **Versions as a time-lapse:** the same program over a week, video by video, to show a child's progress;
   5.4. **Two programs side by side,** Mochi and Onigiri, or two children's solutions to the same square;
   5.5. **A story of stories:** where the creatures end is the sum of their steps and does not depend on the order, while the path drawn does (patterns, P6); so videos of programs that return home can be joined one after another, and the joined video is the video of the joined program;
   5.6. **Live in class:** a teacher streams the stage (never a camera) to CCN TV while the children program together.
6. **Before any child's video is made,** the regulatory document's section 7 is settled with a solicitor, and its own points added:
   6.1. a stage recording holds no face, voice or name, so it is not personal data in itself; a child's name appears only if the grown-up chooses it, as a credit;
   6.2. children have no CCN TV accounts (sign-ups stay closed); a grown-up uploads and authors;
   6.3. videos private by default, never public by link; who sees what, and how a parent removes a video;
   6.4. a new entry in CCN's Rules and laws for CCN TV with children's work, before any use.

## 8. Stage 6: the wider ties (the owner, 28 November 2026, 06:52)

*"These authoring tools will tie into blockchain and Linux phone and free-form language and everything else."*

1. **Blockchain** (CCN Chain Lab, GitHub ccn-chain-lab):
   1.1. **Proof of authorship and of time:** the SHA-256 of a video's source file, of its captions and, for Pyon, of the program itself, kept with the video, and anchored on a public chain so that anyone can check that this work existed in this form at this time; for children, the "blockchain option for IP" already foreseen (`common/rules-and-laws.md`, 2).
   1.2. **Checking it in our own explorer:** CCN Chain Lab shows the anchoring transaction and verifies the hash.
   1.3. **A decision:** CCN Chain Lab is an explorer only, with no wallets or keys of our own; writing an anchor needs either a scientific certification chain such as Bloxberg, or a wallet, which is outside that scope. The owner chooses.
2. **Linux phones** (`projects/linux-phones.md`):
   2.1. **The Desk on the phone:** the page already narrows to one column; to be made comfortable on a phone's screen (Nura, formerly postmarketOS), with large targets for chapters and captions.
   2.2. **Watching together:** a CCN TV video opened in a CCN Voices room, as CCN Voices is to be the phones' calling app.
   2.3. **Pyon on the phone,** with its videos made by the renderer on the Mac, not on the phone.
3. **The free-form language** (`projects/agent-free-form-language.md`, and the upgrade planned before the end of 2026):
   3.1. **Authoring in free form:** "chapter at 1:20, The swing", "make it public on Monday at nine", read into the Desk's own calls, and always shown for review before saving;
   3.2. **A Desk assistant defined by one free-form script,** as CCN's other agents are: what it may change, and what it must never do (it never saves without the review);
   3.3. **Pyon text and free form as captions,** as in section 7.3.2.
4. **Everything else:** the same pattern throughout, as in the CCN Action Gateway and the kernels: each CCN app speaks to CCN TV only through PeerTube's API, and the Desk remains the one place where a person reviews and saves.

## 9. Decisions waiting for the owner

1. **The credits:** the contexts give Lucval; Editors Dara, Lucia; FreeFormer; Kirari-chan. The owner's own record also names Zil (Oversight Directorate; Editor). Which is current?
2. **The name:** "CCN TV Authoring Desk", or another.
3. **Who authors:** the owner alone, or accounts for Lucia, Wayne and Hassan.
4. **Switching on** transcription (stage 2) and the studio (stage 3).
5. **The blockchain anchor:** Bloxberg, another chain, or later (section 8.1.3).
6. **Pyon's videos:** the renderer on the Mac; a Pyon channel; who uploads for the children.

## 10. Proposed for the session of 14:00

1. Review this plan; settle section 9.1 and 9.4.
2. Begin stage 1.5 and stage 2 together: switch on transcription, measure its speed on "Pendulum-learned", and build the caption editor.
3. Agree the shape of stage 5 with the Pyon session, without code until the owner says.

## 11. Rules observed throughout

1. **Nothing is deleted** by the Desk or by these stages; a track or a list is replaced, never removed.
2. **No secret** in any repository, page or record; the owner signs in himself.
3. **Push only on the owner's word**, except the shared contexts and records.
4. **Every global setting journalled;** every new outside service gets its own entry in Rules and laws first.
5. **Every irreversible step** (stage 3, any anchoring) asks plainly first.

---
© Computational Classnotes · CC BY-NC-SA 4.0
