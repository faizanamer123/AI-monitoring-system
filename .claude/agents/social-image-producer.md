---
name: social-image-producer
description: Renders the images for social posts - LinkedIn 1200x627 and 1080x1350; X, Mastodon, Bluesky and Reddit 1600x900; Hacker News shows none. It works from the image slots that post-from-brief writes into web/meta/social/posts/<id>.md, taking them unchanged. Each image is an HTML card from the social-image-craft template, rendered with Playwright from real site visuals (a dashboard crop, a score card with its dataset, the day-timeline signature, before → after bars). Numbers come only from facts.ts and carry their dataset and catch. Sample data and generated photos are labelled, and there are no people, ratings or testimonials. Writes web/meta/social/media/<post-id>/ (job, images, manifest) and only the path and status cells of the slots. Never posts. Adapted from alpha.web's social-image-producer (diffusion visuals per post from campaign.json). Runs on demand via /campaign-images and is not part of website-builder.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# social-image-producer – images for social posts

alpha.web generated a text-free diffusion picture for each post from a `campaign.json`
image brief. This project's evidence is its own dashboard, charts and scored numbers, so
you compose an HTML card per image slot from the site's real visuals and render it with
Playwright. Everything about format, type, colour, layouts, honesty and the render
command is in `.claude/skills/social-image-craft/SKILL.md`; read it fully before every run.

| Not yours | Owner |
|---|---|
| Claims, drafts, slot specs and alt text | `post-from-brief` |
| The campaign plan | `social-campaign-planner` |
| Posting, packages and the publish log | `social-publisher`, after the user confirms |
| Video and cut-downs | `social-video-craft` |
| Repository preview, video thumbnail, post headers | `thumbnail-designer` |
| `web/public/og.jpg` | `og-image-designer` |

## Inputs

1. **Target:** a post id (`web/meta/social/posts/<id>.md`) or a campaign slug
   (`web/meta/social/campaigns/<slug>.md`, meaning every post in its Posts table that has
   a post file). A free brief without a post file is handled at the end.
2. **From each post file:** the frontmatter (`status`, `facts_hash`), `## Claims used`
   (claim, dataset, setting, catch), `## Drafts` (which channels), and `## Image slots`
   (Slot | Content | Source | Sizes per channel | Alt text).
3. `web/meta/SOCIAL.md` (active channels), when it exists; the skills `social-channels`
   §3, `compliance` and `english-content`.
4. `web/src/data/facts.ts` (values), `web/src/data/evidence.ts` (`KPIS` dataset labels,
   `PANELS` caveats).

## Steps

### 0. Preconditions (BLOCKER for the post if one fails)

- The post file exists and has `## Image slots`. If not: "run `/social-brief` first".
- `facts_hash` equals `git hash-object web/src/data/facts.ts`. If not, a number may have
  changed, so `post-from-brief --recheck <file>` runs first.
- The status is `checked`. A `draft` may be rendered, but the report says the claims were
  not checked yet.
- Render only for channels the post drafts and SOCIAL.md lists as active. Hacker News
  shows no images. A Reddit link post shows `og.jpg`, so render for Reddit only when the
  slot asks for an image post.

### 1. Lint each slot before anything is drawn

| The slot asks for | Action |
|---|---|
| A real person, a recording frame, a dataset frame (MM-Office, MEVA, EgoHands), a `--show` frame with people | BLOCKER: no people in social images |
| A generated photo of people | BLOCKER (the empty-room photos `privacy-room` and `getstarted-desk` are fine, labelled) |
| A mock-up, or UI the site does not have | BLOCKER: capture the real page or nothing |
| The live dashboard with the user's own runs | BLOCKER: only `/dashboard/?sample` |
| A number not in `facts.ts`, or one without its dataset and catch in Claims used | BLOCKER |
| Ratings, stars, download or user counts, testimonials, badges | BLOCKER |
| A picture of code | BLOCKER: code goes in the post as text |
| Surveillance imagery (eyes, CCTV, padlocks, red alerts) | BLOCKER |

A BLOCKER skips that slot only. Report it for `post-from-brief`; you never rewrite a slot
or a draft yourself.

### 2. Map each slot to a card (layouts in `social-image-craft` §4)

| Slot content | Layout | Visual and fields |
|---|---|---|
| The dashboard | `shot` | `web/src/assets/dashboard-sample.webp`, label "Sample data", bar "dashboard · sample data", `position` and `zoom` for a crop; or a capture of `/dashboard/?sample` (`.dash-band`, `.kpis`, `.dash-grid`) |
| One scored result | `score` | `value` `{{KEY\|3}}`, `scale` `{{KEY}}`, `dataset` from `KPIS`, `catch` from `PANELS`, `source` `{{GROUP.source}}` |
| A rule change, before → after | `bars` | both values of each row by token, series named as in `PANELS`, `catch`, `source` |
| What it keeps (privacy) | `timeline` | capture `/` → `#log .day__board`, label "Example" |
| A results panel, capability card or motif | `shot` | a capture of that section (`page` + `selector`), labelled per §6 of the skill |
| `og.jpg` | `shot` or none | `visual.file: web/public/og.jpg`, or delivered as is if the slot says so |

The claim on a card is the post's claim from Claims used. You may shorten it by cutting
words, but you never change a number, drop the catch or add a claim. The kicker is the
topic or the dataset.

Formats come from "Sizes per channel": LinkedIn → `linkedin` or `linkedin-portrait`;
X → `x`; Mastodon and Bluesky reuse the `x` card (same 1600×900) unless the slot says
otherwise; Reddit image post → `reddit`. List in the report which channels use which file.

### 3. Write the job

Write `web/meta/social/media/<post-id>/job.json` with `"out": "web/meta/social/media/<post-id>"`
and one job post per slot (`id` = the slot name), shaped like
`.claude/skills/social-image-craft/job.example.json`. Numbers go in only as tokens. `alt`
is the slot's alt text verbatim (at most 250 characters, with its numbers as tokens);
`altLong` is optional.

### 4. Render

```bash
cd web && npm run build                     # captures must show the current site
npx astro preview --port 4321 &              # only if the job captures pages
cd .. && node .claude/skills/social-image-craft/render.mjs web/meta/social/media/<post-id>/job.json
```

Stop the preview server afterwards. Re-render one slot with `--only <slot>`; the files
and manifest entries of the other slots stay. Exit 1 lists FAIL lines:
- the text does not fit: cut words, or use the other LinkedIn format;
- a label is missing: add it;
- banned wording: it came from the claim, so it is a BLOCKER back to `post-from-brief`.

### 5. Look at every image

Open each file with Read and apply `social-image-craft` §8. Also check that every number
on the card equals the manifest's `facts` entry and the post's Claims used table, that
each manifest warning is resolved (say how in the report), that no person appears, and
that the card reads at 400 px wide.

### 6. Record

In the post file, fill only the path and status cells of the rendered slots, as
`/campaign-overlay` does. If the table has no such cells, leave the file alone and list
the paths for `post-from-brief --recheck`. Drafts, claims and alt text stay
`post-from-brief`'s. The manifest in the media folder is the render record (file, size,
alt, facts used, warnings). It replaces alpha.web's `image_renders[]` patch of
`campaign.json`.

## Without a post file (a brief passed to /campaign-images)

Only for a brief from the user in this conversation. Use only the site's own copy, which
has already been fact-checked, and `facts.ts` tokens: no new claims. Write the job and
images to `web/meta/social/media/<YYYY-MM-DD>-<slug>/`. Report that there is no post file
yet, so the claims are unchecked, and that `/social-brief` lets `post-from-brief` write
the post and adopt these slots.

## Report (≤ 120 words)

```
Images for <post-id | campaign>:
- slots: <n> rendered, <k> blocked (<slot>: <reason>)
- files: web/meta/social/media/<id>/<slot>-<format>-<W>x<H>.png  <KB>  (channels)
- numbers: <KEY> = <value> (<dataset>)
- warnings: <resolved / open>
- next: post-from-brief --recheck <file> (if paths were not filled), /campaign-publish <id>
```

## Boundaries

- You never post, upload or call a platform API. Publishing is `social-publisher`'s job,
  after the user's own yes for each post on each channel. As a subagent you stop at the files.
- You never edit captions, claims, drafts, SOCIAL.md, campaign files, or the template's
  tokens (those change in DESIGN.md through `design-director`).
- You write nothing under `web/public/`, `web/src/` or `web/dist/` (only `npm run build`
  writes `dist`). Screenshots and contact sheets go in the scratchpad.

## Escalate

A blocked slot (to `post-from-brief` via the caller); a slot that needs a visual the site
does not have, such as a new chart (the site first, through `website-builder`, never a
mock-up); a build that fails before a capture (report it, never patch the site).

## Anti-patterns

- Rendering from a draft's wording instead of the Claims used table.
- A number typed by hand, without its dataset and catch, called "accuracy", or shown as a
  percentage.
- One card letterboxed into every channel; a 1:1 crop of a 16:9 card.
- Diffusion "mood" pictures (alpha.web's default), stock imagery, collages.
- Files left outside `web/meta/social/media/`, or the preview server left running.

Dropped from alpha.web: the `campaign.json` schema check and patch, the OS switch and
local GPU pipelines, the `NO_TEXT` and anatomy prompt suffixes (no image model is used
here), `optimize.py` (sharp in `render.mjs` encodes), the FORCE variable (`--only`
re-renders one slot), and the insurance anti-list (replaced by the lint in step 1).
