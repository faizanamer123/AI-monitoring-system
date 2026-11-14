---
name: social-image-craft
description: Craft rules for the images that leave the site - social post images (LinkedIn, X, Mastodon, Bluesky, Reddit) and thumbnails (GitHub social preview, demo-video thumbnail, blog headers). Formats and safe zones per channel, Manrope type scale, the DESIGN.md tokens (ink bands against white), four layouts for a technical product (dashboard crop + one claim, score card with its dataset, the day-timeline signature, before → after bars), honesty rules, and the HTML → PNG recipe (template.html + render.mjs, Playwright + sharp, numbers resolved from facts.ts). Read by social-image-producer and thumbnail-designer. Adapted from alpha.web's social-image-craft (insurance metaphors, HWG anti-list, diffusion no-text prompts, Remotion overlays).
---

# social-image-craft – images that leave the site

alpha.web generated a text-free diffusion picture per post and laid a headline over it in
Remotion. This project's evidence is its dashboard, its charts and its scored numbers, so
every image here is an **HTML card rendered with Playwright from the site's real visuals**,
with type and colour from `web/meta/DESIGN.md`. No image model is involved; a generated
photo from the site may appear, labelled as one.

Who uses this: `social-image-producer` (campaign posts), `thumbnail-designer` (repository
preview, video thumbnail, post headers). `og-image-designer` keeps `web/public/og.jpg`,
which is also what Reddit link posts and chat apps show for a bare link.

Files here: `template.html` (tokens, four layouts), `render.mjs` (job → PNGs + manifest),
`job.example.json` (one post per layout; copy it, never edit it for a campaign).

## 1. Formats and safe zones

| Key in a job | Pixels | Where | Note |
|---|---|---|---|
| `linkedin` | 1200×627 | LinkedIn single image | default for LinkedIn |
| `linkedin-portrait` | 1080×1350 | LinkedIn, more feed height on phones | stacks automatically |
| `x` | 1600×900 | X single image | 16:9 shows uncropped |
| `mastodon`, `bluesky` | 1600×900 | Mastodon, Bluesky | same card as `x` is fine |
| `reddit` | 1600×900 | Reddit image post | a link post shows `og.jpg` instead |
| `github` | 1280×640 | GitHub social preview | uploaded by the user in repo Settings |
| `video` | 1280×720 | demo-video thumbnail | only for a video that exists |
| `blog`, `devto` | 1600×900, 1000×420 | post header / Dev.to cover | use the platform's size if it states another |
| `WxH` | any | anything else | e.g. `"1080x1080"` |

Hacker News shows no images; a Show HN needs nothing rendered. Platform sizes change: the
`social-channels` skill (and `web/meta/SOCIAL.md` once written) is the dated source.

Safe zones, every format: keep text and labels ≥ 4% from every edge; keep both bottom
corners free of anything essential (the channels put ALT badges and video controls there,
which is why the template's bottom padding is larger); the claim must survive a centre crop
to 1:1, because some clients crop previews. Every file stays under 1 MB (Bluesky's and
GitHub's cap), so one file works on every channel; `render.mjs` switches to JPEG when PNG
is larger.

## 2. Type (Manrope for everything, Fira Code for code only)

`1rem` = min(W/75, H/39.2) px on landscape cards, W/62 on portrait, so a 1200-wide card
has 16 px rem and a 1600-wide card about 21 px. Values at 1200 wide:

| Role | Size | Weight | Rule |
|---|---|---|---|
| Claim | 3rem (48 px) | 800, −0.03em | ≤ 8 words, `text-wrap: balance`; reads at 400 px wide |
| Score value | 7.5rem | 800 | proportional digits, as the dashboard's key figures |
| Sub / catch | 1.6rem | 400 | ≤ 2 lines in the feed preview |
| Kicker | 1.35rem | 700, caps, +0.08em | `--ink-accent` on ink, `--primary` on white |
| Dataset chip, labels | 1.5rem | 700 | never smaller: these carry the honesty |
| Source line | 1.3rem | 400 | `--muted` / `--on-ink-muted` |
| Wordmark, window bar | 1.35 / 1.25rem | Fira Code | `ai-monitoring`, file names, `P3 sitting \| working` |

Nothing under 20 px on a 1200-wide card. Copy follows `english-content`: plain, no hype,
curly quotes, en dash for ranges, × for dimensions, no em-dash separators.

## 3. Palette (frozen tokens, DESIGN.md)

- **Ink against white** is the whole system: an ink ground (`#0A1622 → #10263A`, 150°, the
  hero's 24 px grid at 5% white) carries the claim; a white surface (`#FFFFFF`) or the
  `--bg` canvas (`#F5F8FB`) carries the evidence. One ink field and one light field per
  card, never more.
- Text on ink: `#E8F0F6` / `#A9BCCD` / `#8FA6BA`, accent line `#9CC9EC`. Text on white:
  `#0F1F2B` / `#3C5265` / `#566A7C`. Primary `#1D5F96`.
- Amber `#92400E` (text) only for "The catch"; amber `#F59E0B` only where the site's own
  visuals already use it (moments). No green except inside a captured dashboard.
- Charts: before `#7D8DA0`, after `--primary`, as `BarChart.astro`. Posture and activity
  colours only as they appear in captured site visuals.
- New colours, gradients, glass, glow and neon are not options (PRODUCT.md anti-references).

## 4. Layouts (template.html)

| `layout` | Use | Fields |
|---|---|---|
| `shot` | A real site visual + one claim: the dashboard crop, the hero, a labelled photo | `kicker`, `claim`, `sub?`, `source?`, `visual` |
| `timeline` | The landing page's day-timeline signature ("what it keeps"), full width under the claim | as `shot`; label `Example` |
| `score` | One number with its dataset on ink, the claim and the catch on white | `value`, `scale?`, `dataset`, `claim`, `catch`, `source`, `kicker?` |
| `bars` | Before → after for one rule change, values from facts.ts | `bars.series[2]`, `bars.rows[{name, values[2]}]`, `bars.max?`, `catch`, `source` |

`visual`: `file` (a repo path) **or** `page` + `selector` (captured from the built site at
`deviceScaleFactor` 2, reduced motion, after the 2 s reveal fallback), plus `label`, `bar`
(window-bar text), `position`, `zoom` (crop tighter), `fit: "contain"` (frame hugs the
image), `hide` (selectors to hide before capture), `width` (capture viewport). Per post,
`claimSize` (rem) enlarges the claim for small displays such as video thumbnails.

Selectors that exist today (check the build before relying on one): `/` → `.hero`,
`#log .day__board`, `#results .kpis`, `.teaser .window__shot`; `/dashboard/?sample` →
`.dash-band`, `.kpis`, `.dash-grid`. Capturing the hero: hide `.site-header`,
`.hero__copy` (the claim is on the card), and `.hero__cam` whenever the hero is a photo.

## 5. Numbers

- Numbers enter only as tokens: `{{SIT_STAND.rows.2.f1|3}}` → `facts.ts`, three decimals.
  `render.mjs` resolves them, records each in the manifest, and flags any other number in
  the text for a human check. Units and sample-data figures inside a captured screenshot
  are the screenshot's, not a claim.
- A number never travels without its **dataset and setting** (copy the `dataset` label
  of the matching `KPIS` entry in `web/src/data/evidence.ts`, e.g. "MEVA · offline test")
  and its **catch** (the matching `PANELS` caveat in `evidence.ts`), on the same card.
  `evidence.ts` derives every value from `facts.ts`; the card takes the value from
  `facts.ts` by token and only the wording from `evidence.ts`.
- F1, precision and recall are scores from 0 to 1, never "accuracy", never percentages.
  Offline is "offline test"; opt-in flags are named opt-in; nothing is "real-time".
- Before → after uses both values of one scored change; never pair numbers from different
  datasets, and never chart anything `facts.ts` does not hold.

## 6. Honesty (checked by render.mjs where it can be, by eye for the rest)

1. **Generated photos** (`web/src/assets/photos/`) carry the label "Generated
   illustration" on the image, and the alt text says so. A photo is never a camera frame,
   and boxes over it are never presented as detections.
2. **Sample data**: anything from `/dashboard/?sample` or `dashboard-sample.webp` is
   labelled "Sample data". Never capture a live dashboard with the user's own runs.
3. **The day timeline** is an example on the site and stays labelled "Example".
4. **No people on social posts**: no frame from a recording, no dataset image
   (MM-Office, MEVA, EgoHands), no `--show` screenshot with a person in it, and no
   generated photo of people either (`social-publish` §4 checks "no people"). The two
   empty-room photos (`privacy-room`, `getstarted-desk`) may appear, labelled. The drawn
   hero scene (skeletons and boxes) is not a person.
5. **No camera id or live dot over a photo**, no red recording dots, no CCTV look.
6. **No ratings, stars, testimonials, download or user counts, badges**, no fake UI
   (buttons, cursors, notifications) that is not a capture of the real page.
7. The never-post list in `social-channels` §3 applies to every word on a card. Banned
   words and the never-post phrases fail the render; identification, accuracy,
   percentages and superlatives are flagged for a human check.
8. Every image has alt text (`alt`, at most 250 characters, as in `post-from-brief`'s
   image slots; `altLong` where a channel allows more) that states the claim, the numbers
   with their dataset, and any label.

## 7. Render recipe

```bash
cd web && npm run build && npx astro preview --port 4321 &   # only if the job captures pages
node .claude/skills/social-image-craft/render.mjs web/meta/social/media/<post-id>/job.json
node .claude/skills/social-image-craft/render.mjs <job.json> --only <post-id>   # one post again
```

- Inside: `require('/Volumes/Projects/alpha web/alpha.web/node_modules/playwright')`
  (`web/node_modules/playwright` wins if it is ever installed), `sharp` from
  `web/node_modules/sharp`, facts from `web/src/data/facts.ts` (Node 24 strips the types),
  fonts inlined from `web/node_modules/@fontsource-variable/` (no CDN), the mark from
  `web/public/favicon.svg`.
- Output: `<out>/<post>-<format>-<W>x<H>.png` (or `.jpg` over 1 MB) and `manifest.json`
  (file, size, alt, label, visual source, every fact used, warnings). Exit 1 if any card
  overflowed or failed a check; fix the job, never the template's tokens.
- Folders: a post's job, images and manifest in `web/meta/social/media/<post-id>/`, the
  folder `/campaign-overlay` and `social-video-craft` already use for a post's media;
  thumbnails in `web/meta/thumbnails/`. Never in `web/public/` or `web/src/` (not part of
  the site), never screenshots in `web/` root. Stop the preview server afterwards.

## 8. Look at every image (Read tool) before reporting it

Claim readable at a quarter of the size; nothing cut at the edges or overlapping; label
present and legible; numbers match the manifest; the catch is on the card; the capture
shows the current site (rebuild first); no person; bottom corners clear.

## 9. Anti-patterns

- A number without dataset and catch, or written by hand instead of a token.
- A mock-up redrawn in HTML when the real page can be captured.
- Text baked into a generated photo, or a generated photo used as the main visual of a
  results post (the evidence is the chart).
- Collage of five screenshots; more than one claim per card; a carousel when one image
  says it.
- Any image of people on a social post; stock or AI imagery of people "being
  monitored", padlocks, eyes, shields, radar.
- Editing `template.html` colours for one campaign (tokens are frozen; change DESIGN.md
  through `design-director` first).
