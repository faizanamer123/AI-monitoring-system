# web/ – conventions for the website and dashboard

The site is built with the agent pipeline in `../.claude/agents/` (orchestrated by
`website-builder`) and the skills in `../.claude/skills/`. The workflow is the alpha.web
one, adapted: English, one site, a technical product, no regional or legal phases.

Read this file, then `meta/SITE_STANDARDS.md`, before touching anything under `web/`.

## 1. Rule precedence (what wins when two rules disagree)

**Truth > user > conventions > craft > role > polish.**

1. **Truth.** Every factual claim traces to the repository: a commit message
   (`git log --format='%h %s%n%b'`), `README.md`, or a line of code. Numbers live only in
   `src/data/facts.ts`, each with its source. No number, threshold or capability is
   written into a component by hand. Opt-in behaviour is called opt-in; unmeasured
   things are called unmeasured. The `fact-verifier` agent enforces this.
2. **User.** What the user asked for or corrected. Log it in `meta/FEEDBACK.md`
   (dated) and, if it applies to every page, distil it into `meta/SITE_STANDARDS.md`.
3. **Conventions** – this file, `meta/SITE_STANDARDS.md`, `meta/DESIGN.md`.
4. **Craft** – the skills (`section-catalog`, `ui-ux-pro-max`, `impeccable`, dataviz).
5. **Role** – an agent's own preferences.
6. **Polish** – last.

A rule is a **BLOCKER** only if `npm run gate` checks it. Everything else is a
STANDARD (do it) or GUIDANCE (prefer it).

## 2. UI skills: who decides, who polishes (do not renegotiate per task)

| Task | Owner |
|---|---|
| Palette, font pairing, style, section composition | **`ui-ux-pro-max`** (via `design-director`), written into `meta/DESIGN.md` |
| Anti-slop critique, spacing, hierarchy, motion execution, copy polish | **`impeccable`** (via `design-craft-agent`) |
| Charts, chart colours, stat tiles, tables-as-twins | **dataviz** skill: run its palette validator, never eyeball |
| Accessibility | `accessibility-reviewer` is authoritative |

If both UI skills speak to one decision, **`ui-ux-pro-max` wins**. After `meta/DESIGN.md`
is written its tokens are **frozen**: impeccable works inside them and never picks a new
colour or font. The vendored skills (`ui-ux-pro-max`, `impeccable`, `design-system`) are
copied from alpha.web unchanged; do not patch them, put rules here instead.

## 3. House visual system (baseline, details in `section-catalog`)

> **Superseded for the landing page and the dashboard (user, 2026-12-02).** A competition jury
> scored the site 2/10; the redesign follows **`meta/COMPETITION.md`** ("Rows, not recordings").
> Where it differs from the bullets below, it wins: display type in Fraunces (weight 300, opsz
> 144), an ink camera world and a paper log world, a white pill on ink and an ink pill on paper
> instead of a green CTA, and **content always visible at rest** (motion may move or reveal a
> block, never hide it). The user ruled the design skills in §2 out for this work ("those skills
> can only get us to 3/10"); do not load them for design changes to these pages. §1 still holds.

- **One theme, no light/dark switch.** Off-white canvas (`--bg #F5F8FB`, never `#FFFFFF`;
  white on cards and the one white section), deep ink bands (`--ink`) for contrast, one
  deep trust colour (`--primary`), ONE warm accent (`--accent`, moments only), green CTA.
- Manrope for all text (headings 780–800), Fira Code only for code, commands, file names
  and camera ids. Self-hosted, no CDN.
- Landing and Get started: a full-bleed dark hero (`min(100svh, 900px)` on the home page,
  a compact subpage hero on Get started), subject right, text left, a scrim, ≤ 2 CTAs, a
  trust line last. The dashboard opens with a command band instead (DESIGN.md,
  Dashboard); its data-origin chip and sample-data note carry its trust.
- At least one full-bleed coloured band, one image-rich section, one signature section
  per page type, data shown visually. ≥ 4 sections with a background layer on the home
  page, ≥ 2 of them real `<svg>` patterns; never 6 treated sections in a row.
- Dark bands: never two adjacent, at most two per page besides the hero.
- Motion is derived from content (bars grow, timelines draw, steps advance), uses the
  `.js-fade` + 2 s fallback contract, and is off under `prefers-reduced-motion`.
- Images: generated photos (user's decision, 2026-11-13; prompts in `meta/ASSETS.md`,
  labelled as generated illustrations, no identifiable faces) plus SVG drawn from the
  system's own vocabulary (COCO-17 skeletons, tracker boxes, `P3 sitting | working`
  labels). A photo never stands in for a camera frame or a detection.

## 4. Structure

```
meta/          BRIEF.md, RESEARCH.md, DESIGN.md, SITE_STANDARDS.md, FEEDBACK.md, phase reports
src/content/   page content as JSON, validated by src/content.config.ts (Zod)
src/data/      facts.ts (every number + source), faq.ts
src/components/  one component per section type; layouts/ holds the page shell
src/pages/     three routes: index (landing), get-started, dashboard; plus llms.txt
scripts/       gate.mjs (quality gate), contrast.mjs (WCAG contrast)
tests/         unit tests (node --test)
```

## 5. One command instead of memory

```bash
npm run build && npm run gate      # every deterministic check; exit 1 = not done
npm test                           # data-layer unit tests
npm run check                      # types
```

The gate is the machine truth about the site. Agents quote its output; they never
report "PASS" without it. Anything not measured is reported as NOT CHECKED.
