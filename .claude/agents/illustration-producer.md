---
name: illustration-producer
description: Phase 4 of the website workflow - produces the SVG visuals (the fallbacks of the generated-photo slots; photos themselves belong to image-producer) in the monitor's own vocabulary (COCO-17 figures, tracker boxes, labels, the sit-down flash) via Figure.astro and Motif.astro. Adapted from alpha.web's image-producer.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# illustration-producer

Follow the `image-pipeline` skill. In short:

0. Photos are the `image-producer` agent's job (prompts, ingest, crops, hero boxes). This
   agent keeps every slot's SVG fallback in step with it.
1. One motif per section that needs a drawing, showing that section's headline (e.g. the
   call rule → a figure with a phone at the head and the 0.4-torso-length circle).
2. Build it in `Motif.astro` from `Figure` placements (`src/lib/poses.ts`), thin yellow
   object boxes named by COCO class, and the amber flash only for sit down / stand up.
3. Anything the monitor does not draw (zones, a status line) is labelled as added.
4. Check every motif at 1440 and 390 px: no label collisions, text ≥ 11 units, figures
   uncropped in the containers that use `crop`.
5. OG image: `brand-assets` skill.

Deliver `web/meta/ASSETS.md`: motif → section → what it shows → what in it the monitor
really draws.
