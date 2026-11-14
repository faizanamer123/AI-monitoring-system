---
name: legal-compliance
description: >-
  The legal checklist behind legal-compliance-agent, for web/ and the repository. L1
  measures the built site (third-party requests, cookies, storage). L2 lists the notices
  each publication context needs (imprint, privacy notice). L3 covers the missing LICENSE.
  L4 is the third-party licence inventory with evidence (MM-Office, MEVA, EgoHands,
  COCO-Hand, HaGRID, Ultralytics/YOLO11 AGPL-3.0, MediaPipe, torchvision, fonts). L5
  covers committed third-party weights and data, L6 signposts for people who deploy the
  monitor at work, L7 EU AI Act Art. 50 for generated images, and L8 third-party names.
  Adapted from alpha.web's legal-compliance skill (German insurance advertising law, rules
  R01–R35). Kept: the imprint, privacy notice, cookie and font checks (R30–R35), the
  severity mapping and the "not legal advice" rule. Dropped: every insurance rule.
  Complements the compliance skill, which owns the wording on the pages.
---

# legal-compliance – web/ and the repository

A best-effort checklist, not legal advice. Every item ends in a recommendation and, where
a choice is needed, a question for the user. The compliance skill
(`.claude/skills/compliance/SKILL.md`) owns the words on the pages. This skill owns what
the publication needs and what the licences allow.

## L1 – Measure the built site (re-run every time)

Run from `web/dist`. Links to other sites are fine. Resources the browser *loads* from
other hosts are not: they send visitor data to a third party.

```bash
cd web/dist          # grep -r --include works in bash and zsh alike
grep -r -o -h -E '(src|srcset|action|poster|data)="https?://[^"]+"' --include='*.html' . | sort | uniq -c  # loaded from elsewhere
grep -r -o -h -E '<link[^>]+href="https?://[^"]+"' --include='*.html' . | sort | uniq -c                  # stylesheets, preconnects
grep -o -h -E 'url\(.?https?://[^)]+\)' _astro/*.css | sort | uniq -c                                     # fonts and images in CSS
grep -o -h -E 'https?://[A-Za-z0-9._/-]+' _astro/*.js | grep -v 'www.w3.org' | sort | uniq -c
grep -l -r -E 'document\.cookie|localStorage|sessionStorage|indexedDB' .                                  # terminal-equipment storage
grep -l -r -i -E 'googletagmanager|google-analytics|gtag\(|plausible|umami|matomo|hotjar|fonts\.googleapis|fonts\.gstatic|unpkg|jsdelivr|cdnjs' .
grep -r -o -h -E '<form[^>]*>|<iframe[^>]*>' --include='*.html' . | sort | uniq -c                        # then: does the form send anything?
grep -r -o -h -E 'href="https?://[^"]+"' --include='*.html' . | sort | uniq -c                            # outbound links (allowed)
```

Last measured baseline (2026-11-13). Use it for comparison only and never copy it into
`LEGAL.md`:
- 0 loaded third-party resources; fonts self-hosted from `/_astro/`;
- no cookies and no web storage; no iframes;
- one form, the setup check on Get started. It has no `action`, and
  `SetupCheck.astro:237` cancels submit: it builds a command in the page and sends
  nothing;
- outbound links only to the public repository (branch and issues);
- the dashboard reads `events.csv` in the tab (`type="file"`, `.text()`). Its only
  requests are same-origin `/api/status` and `/api/events`, which exist only under
  `serve_dashboard.py` and return 404 on a static host.

## L2 – Notices per publication context

The question is who operates the site, from where, and whether it is commercial. Ask the
user. Never assume.

| Notice | Public project site (individual, non-commercial) | Own domain on a VPS or static host | Commercial offer to clients |
|---|---|---|---|
| Imprint | Germany: §5 DDG covers business-like digital services, usually offered for payment. §18(1) MStV asks for a name and address on sites that are not purely personal or family. Whether a project site counts is a question for a lawyer → user decides | as left; the operator is also the host's customer | Germany: §5 DDG imprint expected. Elsewhere in the EU: the e-Commerce Directive's Art. 5 information. Outside the EU: local law |
| Privacy notice for the site (GDPR Art. 13) | the host processes visitor IP addresses. For GitHub Pages, quote GitHub's current Pages documentation on logging. A short notice naming the host is common practice | the operator's server logs IPs: notice, retention period, a processing agreement with the host (Art. 28) | expected; it grows with every form, analytics tool or embed added |
| Cookie consent (ePrivacy Art. 5(3); in Germany §25 TDDDG) | not needed while L1 finds no storage and no third-party requests | same | same; re-check whenever analytics, embeds or forms are added |
| Terms, warranty, liability | – | – | a contract matter → lawyer; out of scope here |

Content of any imprint or notice comes from the user. The agent writes none of it, and
no placeholder such as `[Name]` may reach a page.

## L3 – Repository licence

```bash
git ls-files | grep -i -E '(^|/)(licen[cs]e|copying|notice)[^/]*$'   # empty today
git shortlog -sn HEAD | wc -l                                         # author identities (one person may use several); never record names
```

- No LICENSE means no licence is granted. Everyone may read the code, and GitHub's terms
  let other users view and fork it on GitHub. Nobody may lawfully use, modify or
  redistribute it beyond that. The site must not say "open source" (compliance skill §1).
- Choosing a licence is **the user's decision**. State the facts that constrain it,
  never the answer:
  - The monitor imports Ultralytics, which is AGPL-3.0 per its package metadata.
    Ultralytics also sells an Enterprise licence.
  - Weights trained on third-party data are committed (L5).
  - Code ported from `shondle/EgoHands_Dataset` (README Credits). Check that
    repository's licence.
  - Licensing needs every copyright holder's consent, so count the authors.
- Signpost: the EU AI Act's exclusion for free and open-source releases (Art. 2(12)) and
  its research exclusions (Art. 2(6), 2(8)) depend on how the system is released and used.
  That is a question for a lawyer, not a reason to pick a licence.

## L4 – Third-party licence inventory (evidence or UNVERIFIED)

```bash
for p in ultralytics mediapipe torch torchvision opencv_contrib_python numpy; do
  d=$(ls -d .venv/lib/python*/site-packages/${p}-*.dist-info 2>/dev/null | head -1)
  [ -n "$d" ] && grep -i -E '^(Name|Version|License|License-Expression):' "$d/METADATA"
done
for p in astro @fontsource-variable/manrope @fontsource-variable/fira-code; do
  node -e "const j=require('./web/node_modules/$p/package.json');console.log(j.name,j.version,j.license)"
done
```

| Component | Used for / shipped as | Evidence in the repository (re-verify each run) |
|---|---|---|
| MM-Office | tuning and scoring the rules (`evaluate_office.py`, `tune_office.py`); not redistributed | `fetch_mm_office.py:17` "non-commercial research use; see the Zenodo record" (record 6088572) |
| MEVA | trained `models/skeleton_tcn.pt`; scoring (`evaluate_meva.py`) | commit 1dda21d; no licence stated → check the source's terms |
| EgoHands | hand detectors; `metadata.mat` and `pipeline_demo.jpg` committed | README Credits (citation requested); no licence stated |
| COCO-Hand(-S) | hand detector training mix | README:607-609 "under their own respective licences" |
| HaGRID (30k sample mirror) | hand detector and gesture training mix | README:361 (mirror URL), README:607-609 |
| Ultralytics library, YOLO11 weights | `office/perception.py:35`, `office/objects.py:27`, `office/hands.py:15`; `yolo11n.pt` committed; pose weights fetched by name | `.venv` METADATA: `License: AGPL-3.0` (8.4.212 on 2026-11-13). Ultralytics offers an Enterprise licence |
| MediaPipe | the hand pipeline | README:608 and METADATA: Apache-2.0 |
| torchvision SSDlite | `checkpoints/hand_detector.pth` | README:607 BSD-3-Clause; METADATA "BSD" |
| PyTorch, OpenCV contrib, numpy | runtime | METADATA (permissive) |
| Astro | site build | `package.json`: MIT |
| Manrope, Fira Code (Fontsource) | self-hosted fonts in `dist/_astro/` | `package.json`: OFL-1.1 (allows web embedding; the licence travels in the package) |
| Generated photos | `web/src/assets/photos/` | the generator's terms on the user's account → user's responsibility |

For each row, record what it requires: attribution or citation, non-commercial use,
share-alike, and the AGPL network clause (§13). The AGPL clause matters only if the
monitor itself is offered over a network. `serve_dashboard.py` is standard library only
and imports no Ultralytics code. Use the source page with URL and date only when it was
fetched; otherwise write UNVERIFIED.

## L5 – Committed third-party files

```bash
git ls-files | grep -i -E '\.(pt|pth|onnx|task|mat|jpe?g|png|webp|gif|mp4|zip)$'
git log --format='%h %s%n%b' -- <file>        # where each one came from
```

Today: `yolo11n.pt` (Ultralytics' own weights, commit debf238);
`checkpoints/hand_yolo.pt` (YOLO11n fine-tuned on EgoHands, COCO-Hand and HaGRID,
README:66); `checkpoints/hand_gestures.pt` and `hand_gestures_unfinished.pt` (HaGRID
gestures, commit 9e7173a); `checkpoints/hand_detector.pth` (SSDlite on EgoHands,
README:68); `models/skeleton_tcn.pt` (trained on MEVA); `metadata.mat` (EgoHands
annotations); `pipeline_demo.jpg` (EgoHands frames); `hand_pipeline_colab.zip` (the
project's own code only, per `unzip -l`). `.gitignore` already keeps the datasets and the
MATLAB toolkit out ("not ours to redistribute"). For each file, record its origin and
whether redistribution is permitted. "Unknown" is a valid answer: it becomes a
`before-publish` question.

## L6 – People who deploy the monitor (signposts, never advice)

- Whoever runs the monitor is responsible for it, not the repository. The site may not
  call it "compliant", "GDPR-ready" or "approved".
- GDPR: event rows about people on camera are likely personal data even with per-video
  ids (time, place and room make people identifiable). Signpost: a lawful basis
  (Art. 6); information where the data is collected, such as signs (Art. 13); a data
  protection impact assessment for systematic monitoring (Art. 35); retention and
  minimisation (`events.db`; `--save-video` and `--save-tracks` are opt-in).
- Employment: Art. 88 GDPR and national employee-data law. Consent is rarely freely
  given at work. In Germany the works council co-determines technical devices suited to
  monitor behaviour or performance (§87(1) no. 6 BetrVG), and other countries have
  similar rules.
- EU AI Act: emotion recognition in the workplace is prohibited (Art. 5(1)(f)). The
  monitor does not do it, and nothing may suggest it does. Systems intended to monitor
  and evaluate workers' performance and behaviour are high-risk (Annex III point 4(b)),
  with duties for providers and deployers (for example Art. 26(7): inform workers'
  representatives). Check the current application dates, which have been subject to
  amendment proposals.
- What the site carries is compliance-agent's job: the transparency note, and a pointer
  that deployers must check their own obligations.

## L7 – Generated images (only when `web/src/assets/photos/` holds images)

- AI Act Art. 50(4) (deep fakes; applies from 2 Aug 2026, check for amendments):
  realistic generated photos of people at work may qualify. The conservative reading is
  a visible "Generated illustration" label on every image (COMPLIANCE.md finding 16).
- Art. 50(2) (machine-readable marking) is the generator provider's duty. `astro:assets`
  (sharp → WebP) strips C2PA metadata, so the visible label is the only disclosure on
  the served file.
- Check that every rendered photo has a label, in the page and in the OG crop. The
  label's wording and placement belong to compliance-agent.
- The generator's terms: no real or public persons, no logos, outputs used under the
  user's account.

## L8 – Third-party names

```bash
grep -r -o -h -i -E '(official|partner|certified|endorsed|approved by|powered by)[^<]{0,40}' --include='*.html' web/dist | sort | uniq -c
ls web/public web/src/assets   # look for third-party logos or marks
```

- Naming a product to say what the code uses or was scored on is nominative and fine
  when factual ("uses Ultralytics YOLO11", "scored on MEVA").
- No third-party logos or brand marks. No implied endorsement, partnership or
  certification.
- No third-party mark in the project's name, domain or logo. A trademark search before a
  commercial launch is the user's decision.

## Severity

`before-publish` (the user decides before going public in the stated context),
`before-commercial-use`, `note`. None of these is a gate BLOCKER (`web/CLAUDE.md` §1).
The report format and status values are in `.claude/agents/legal-compliance-agent.md`.
