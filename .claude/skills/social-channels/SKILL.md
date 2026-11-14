---
name: social-channels
description: The social channels that fit this project (a public code repository with a website and a dashboard) and how each one works - job, reader, length limits, link and tag rules, media, edit and delete behaviour, community rules (Show HN, subreddit sidebars) - plus the never-post list and a character counter. Read by social-media-definer, post-from-brief, social-campaign-planner and social-publisher. Adapted from alpha.web's social-channels (SOCIAL.md -> social.json -> footer icons for insurance sites); the footer pipeline is dropped because this site shows no social links.
---

# social-channels – this project

alpha.web kept each site's accounts in `meta/SOCIAL.md`, converted them to `social.json`
and rendered footer icons. This site has no social links, and adding them is a website
change for `website-builder`, not for the social agents. What carries over is one file,
`web/meta/SOCIAL.md`, written by `social-media-definer` and read by every other social
agent. Its template lives in `.claude/agents/social-media-definer.md`.

## 1. Channels that fit a technical, public repository

Limits change. The values below are general knowledge as of 2026-11-13, not fetched from
each platform (only the HN rules in §2 were); `social-media-definer` re-checks what it can
and records the date in SOCIAL.md, and a platform's own composer always wins.

| Channel | Job here | Main reader | Limits | Tags / flair | Media | Edit / delete |
|---|---|---|---|---|---|---|
| GitHub README + Releases | The canonical description; release notes for each change worth announcing | everyone who clicks through | Markdown | – | screenshots, short video | release notes editable; the README is a code change the user commits |
| Hacker News, Show HN | One post per substantive release people can try | developers, CV people | title starts `Show HN:`, ≤ 80 characters; optional text | none | none | short edit window, then only the moderators |
| Reddit r/computervision | Project post: method, results, limits | CV practitioners | title ≤ 300 characters | flair if the sub requires it | images without people | body editable, title never |
| Reddit r/MachineLearning | Evaluation-focused project post, only if current rules allow | ML researchers | title tag for projects, usually `[P]` (check) | title tag | images | as above |
| LinkedIn | Privacy stance plus one measured result, for facilities, workplace and evaluating readers | facilities, workplace research, clients | 3,000 characters; roughly the first 200 show before "see more" | 0–3 | 1200×627, 1080×1080 or 1080×1350 image; native video | editable, deletable |
| X | One claim, its catch, the link; at most a 4-post thread | developers, CV | 280 characters; every URL counts as 23 | 0–2 | up to 4 images or 1 video, alt text | deletable; edit depends on the account tier |
| Bluesky | Same job as X | developers, researchers | 300 characters, URL counted in full; API links need facets to be clickable | 0–2 | up to 4 images or 1 video, alt text | no edit: delete and repost |
| Mastodon | Same job as X; hashtags are how posts are found | developers, researchers | 500 characters on a default server (server-dependent); every URL counts as 23 | 2–4, CamelCase (`#ComputerVision`) for screen readers | up to 4 images, alt text expected by the community | editable |
| Dev.to / Medium | Long-form: how it works, how it was scored, what failed | developers, researchers | Dev.to ≤ 4 tags, Medium ≤ 5 | tags | images; code as text, never as a picture | editable |
| YouTube | The demo (`social-video-craft`) | everyone | title ≤ 100, description ≤ 5,000 characters | 0–3 | video + SRT captions | editable, deletable |

Not suggested: Instagram, TikTok, Facebook, Pinterest, Threads (no technical reader for
a code repository there, and people-centred visuals are off limits here). The user can
still ask for one; the definer then records its job and rules like any other channel.

## 2. Community rules (quote them, with the date read)

- **Show HN** (news.ycombinator.com/showhn.html, read 2026-11-13): "Show HN is for
  something you've made that other people can play with." Off topic: "blog posts,
  sign-up pages, newsletters, lists, and other reading material." "Please make it easy
  for users to try your thing out, ideally without barriers such as signups or emails."
  "Please don't ask friends to upvote or comment." Minor updates do not qualify; the
  author must be around to discuss it in the comments.
- **HN guidelines** (news.ycombinator.com/newsguidelines.html, read 2026-11-13): "Please
  don't use HN primarily for promotion." No uppercase or exclamation points in titles,
  no "saying how great an article is", "don't editorialize". "Don't solicit upvotes,
  comments, or submissions."
- **Reddit**: the pages could not be fetched from this environment on 2026-11-13. Each
  subreddit's sidebar rules win over anything here. The old "9:1" guideline (about one
  self-promotional post per ten contributions) is no longer a sitewide rule, but many
  subreddits still apply something like it. Until the user has read the current rules
  and confirmed them, a subreddit stays `candidate` in SOCIAL.md.
- **Mastodon**: each server has its own rules page (`https://<server>/about`).

## 3. Never post (canonical list; SOCIAL.md copies it and may add to it)

1. **Identification**: "recognises", "knows who", "tracks employees", re-identification.
   Ids are anonymous per-video tracks (`P3` is a track, not a person).
2. **Surveillance framing**: "catch", "watch your staff", "productivity tracking", "who
   is slacking", "employee monitoring", CCTV looks, red alert imagery.
3. **Unsourced or bare numbers**: every number comes from `web/src/data/facts.ts` and
   travels with its dataset, setting (offline test, opt-in flag) and catch from
   `evidence.ts`, in the same post. F1, precision and recall are never "accuracy" and
   never percentages. No "real-time" for the office monitor (no live fps was recorded).
   Unmeasured things are called unmeasured.
4. **People's images**: no photo, frame or video of real people, including dataset frames
   (MM-Office, MEVA, EgoHands). The site's generated photos only with the label
   "generated illustration", never presented as a detection.
5. **Licence and legal claims**: never "open source" (the repository has no LICENSE
   file); no "GDPR-compliant", "legal to use", "approved"; commercial use is something
   the reader checks per dataset and model (`compliance` skill).
6. **Personal data**: no names, e-mail addresses, phone numbers or home-folder paths; no
   tagging people or organisations without the user's go-ahead.
7. **Engagement bait**: no asking for upvotes, stars, comments or shares anywhere.
8. **Hype**: the banned words of `english-content`, "AI-powered", superlatives ("first",
   "best", "only") without a source, emoji as decoration.
9. **Secrets**: tokens, keys, env values, internal URLs.
10. **Unshipped work**: nothing a fresh clone of `office-monitor` cannot run.

## 4. Counting characters

```bash
python3 -I - path/to/draft.txt <<'PY'
import re, sys
t = open(sys.argv[1], encoding='utf-8').read().strip()
print('characters:', len(t), '| each URL as 23 (X, Mastodon):', len(re.sub(r'https?://\S+', 'x' * 23, t)))
PY
```

Bluesky counts the URL in full. Keep a 10-character margin under every hard limit.
