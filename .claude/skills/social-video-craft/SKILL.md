---
name: social-video-craft
description: A short screen-recorded demo of this project for social channels - the dashboard with sample data (labelled as simulated sample data in every shot) and an annotated `--save-video` / `--show` clip with `--blur-faces` - with a script, a length and aspect per channel, burned-in captions plus an SRT, a recording recipe (Playwright for the dashboard, the monitor's own annotated video for `--show`), encoding, and frame-by-frame checks (no real people's faces, no personal paths, numbers from facts.ts). Read by social-campaign-planner, post-from-brief and /campaign-add-video. Replaces alpha.web's social-video-craft (Grok Imagine text-to-video prompts with generated people); no generated video here.
---

# social-video-craft – this project

alpha.web wrote text-to-video prompts with people in cafés. This project shows its own
software instead: the dashboard and what `office_monitor.py` draws. No generated video,
no stock footage, no music by default, no real people's faces.

## 1. What the demo shows (master cut, about 75 s, 16:9)

| Time | On screen | Burned-in caption | Source |
|---|---|---|---|
| 0–4 s | Dashboard loading sample data, the sample-data note visible | "An office monitor that writes events, not video." | `/dashboard/?sample` |
| 4–18 s | Summary sentence, key figures, people over time | "Simulated sample data: a quarter hour on two cameras." | dashboard |
| 18–30 s | Moments feed, time split | "Each row: an anonymous track id, a label, a start and an end." | dashboard |
| 30–48 s | Annotated clip of the user's own desk | "Boxes, skeletons and labels as the monitor draws them. Faces blurred (--blur-faces)." | `--save-video --blur-faces` |
| 48–58 s | `head -5 events.csv` in a terminal with a neutral prompt | "What it keeps: rows in events.db and events.csv." | the same run |
| 58–70 s | The results panel from the landing page | one claim with dataset and catch, e.g. "Sit down / stand up: F1 0.447, offline test on MEVA, opt-in model. The live path is not re-scored." | site |
| 70–75 s | Text card | the repository link and "Tell the people in the room." | `facts.ts` `BRANCH_URL` |

Rules: every number on screen is in `web/src/data/facts.ts` and carries its catch in the
same caption; "sample data" is visible whenever the dashboard is; the clip shows only
what `draw()` in `office_monitor.py` draws (boxes, skeletons, `P3 sitting | working`
labels, object boxes, the sit-down/stand-up flash; never zones, never an ENTER flash).

## 2. Lengths per channel

| Channel | Cut | Aspect | Captions |
|---|---|---|---|
| YouTube | master, 60–120 s, chapters from 0:00 | 16:9, 1920×1080 | SRT upload + burned in |
| YouTube Shorts | ≤ 60 s, optional | 9:16 | burned in; only if the dashboard stays legible |
| LinkedIn | 30–60 s | 16:9 or 1:1 | burned in (feeds autoplay muted) + SRT |
| X, Bluesky, Mastodon | 20–45 s | 16:9 | burned in; alt text describes the video |
| GitHub release / README | ≤ 15 s silent loop | 16:9 | none; the user decides whether to commit it |
| Hacker News, Reddit | link the YouTube video; Reddit may take a native upload | 16:9 | burned in |

Cut-downs keep the order: dashboard → annotated clip → one result → link.

## 3. Recording

**Dashboard** (deterministic, re-recordable when the UI changes):
1. `cd web && npm run build && npx astro preview` (serves on port 4321 by default).
2. A Playwright script in the scratchpad (never in the repository), Playwright resolved as
   the `playwright-tester` agent does. `browser.newContext({ viewport: { width: 1920,
   height: 1080 }, recordVideo: { dir: <media>/raw, size: { width: 1920, height: 1080 } } })`,
   open `/dashboard/?sample`, wait for the charts, scroll with `page.mouse.wheel` in small
   steps, pause 2–3 s per caption, `await context.close()` to write the WebM.
3. Captions: inject a fixed caption element during recording (site font, ink background,
   white text, bottom of the frame, never over `#sample-note`), timed from the script.
   This needs no ffmpeg `subtitles` or `drawtext` filter, which not every build has.
4. If the WebM looks soft, the user records the browser window with macOS screen
   recording (Shift-Command-5) instead.

**Annotated clip** (the user records it; only people who agreed to appear):
```bash
python office_monitor.py --save-video --blur-faces --show --out ../results/demo-recording
```
Use a separate `--out` folder so the demo does not append to real runs; stop with q in
the window so `summary.csv` is written. The annotated video is `<out>/<name>.mp4` (codec
mp4v; re-encode before posting). `--blur-faces` blurs only heads the pose model finds
with a head keypoint above 0.3 confidence, so check every frame (§5). No MM-Office, MEVA
or EgoHands footage: MM-Office is licensed for non-commercial research, and nobody in
those datasets agreed to appear in a promotion.

## 4. Encoding

Check the tool first: `ffmpeg -hide_banner -version` must exit 0 (on 2026-11-13 the
Homebrew build here failed to load `libx265`; reinstalling software is the user's call).
Then H.264, `-pix_fmt yuv420p`, 30 fps, `-movflags +faststart`, no audio track unless the
user records a voice-over; music only with a licence the user names.

```bash
ffmpeg -i in.webm -c:v libx264 -pix_fmt yuv420p -r 30 -an -movflags +faststart out.mp4
```

Write `captions.srt` from the script (≤ 42 characters per line, ≤ 2 lines, 1–6 s each).
Files go to `web/meta/social/video/<slug>/` (script, captions, cuts); report their sizes
and let the user decide whether large videos are committed. The thumbnail (format
`video`, 1280×720) comes from `thumbnail-designer` via the `social-image-craft` skill.

## 5. Checks before a video is attached to a post

1. Faces: `ffmpeg -i out.mp4 -vf fps=1 <scratch>/frame_%03d.png`, then look at every
   frame. Any unblurred real face, reflection or photo of a person: fail.
2. Personal data: no username in a prompt or path (`/Users/...`), no e-mail, no
   notifications, bookmarks, other tabs or window titles; no token or env value.
3. Sample label visible in every dashboard frame.
4. Numbers on screen: run the 3-decimal check from `post-from-brief` on `captions.srt`.
5. Duration, resolution and size fit the channel: `ffprobe -v error -show_entries
   format=duration,size:stream=width,height -of default=nw=1 out.mp4`.
6. Alt text / description written (what is on screen, that the data is simulated).
