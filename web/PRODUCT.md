# Product

## Register

brand

## Users
Three readers arrive at the landing page. Developers and students who might run the
office monitor on their own camera want to know what it detects, how, and what it takes
to install. Researchers want the measured results and how they were scored. Facilities
or office people want to know what the camera keeps and whether it identifies anyone.
The dashboard's user has a run in hand (a live webcam or an `events.csv`) and wants to see
who was in view, what each person did, and how the time split. Context: a desk, daylight,
a laptop, sometimes with the monitor running beside the browser.

## Product Purpose
An office activity monitor that tracks people on a camera and writes a table of events
(posture, phone use, calls, computer work, sit down / stand up, enter / exit) instead of
keeping video. The site explains what it records and never records, shows every scored
result with its trade-offs and gaps, gets a reader from clone to a running monitor
(including a four-question check that builds their command), and reads the logs in a
dashboard. Success: a reader trusts the numbers because the limits are on the same page,
and a developer goes from the landing page to a live dashboard without getting stuck.

## Brand Personality
Honest, technical, calm. Plain sentences, measured claims, the catch next to every
number. Confident about what was measured, explicit about what was not. The visual
vocabulary is the monitor's own (COCO skeletons, tracker boxes, event rows), not stock
imagery. Emotional goal: credibility and ease, never alarm.

## Anti-references
- Surveillance marketing: security-camera sales pages, red alert banners, "catch them
  in the act", facial-recognition imagery.
- Generic AI SaaS: violet/cyan gradients, glass cards, "AI-powered" hero metrics, neon
  on black.
- Academic paper: dense text-only pages, tables without visuals.
- The alpha.web insurance sites' look (their colours, photos, fonts): the site borrows
  their mechanics only (hub selector, browser check, CTA bands, FAQ).

## Design Principles
1. Show the evidence where the claim is: every number carries its source and its catch.
2. Practice what you preach: the site keeps nothing either; the dashboard reads files
   in the tab and the illustrations show only what the monitor draws.
3. One page, one job: a landing page to understand, Get started to run, a dashboard to
   read. A new page must do a job none of these can.
4. Calm over loud: restrained colour, motion that explains (skeletons draw, bars grow),
   nothing that alarms.
5. Technical, not academic: data shown visually with a table twin, copy short and plain.

## Accessibility & Inclusion
WCAG 2.1 AA: 4.5:1 text contrast (3:1 large text and UI graphics) in light and dark
themes, full keyboard use with visible focus, `prefers-reduced-motion` honoured, content
visible without JavaScript, colour never the only signal (shapes and labels in charts),
every chart with a table twin, targets ≥ 44 px for primary controls.

The visual system (tokens, type, composition) lives in `meta/DESIGN.md`; this file is
the strategic context impeccable reads first.
