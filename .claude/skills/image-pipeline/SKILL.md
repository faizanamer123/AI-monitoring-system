---
name: image-pipeline
description: How web/ gets its images - generated photos (OpenAI, prompts in meta/ASSETS.md, slots in src/data/photos.ts with SVG fallbacks), SVG illustrations in the monitor's own vocabulary (COCO-17 figures, tracker boxes, labels), the dashboard screenshot, and the OG render. Adapted from alpha.web's image-pipeline (OpenAI gpt-image-1).
---

# image-pipeline – web/

Since 2026-11-13 the site uses generated photos, on the user's instruction ("use images in
homepage, prompts I will generate with OpenAI"), the way alpha.web does. The user renders
them; this pipeline writes the prompts, builds the slots and checks the results.

1. **Generated photos.** One prompt per slot in `web/meta/ASSETS.md`, in alpha.web's
   format: subject + the shared STYLE block (palette hexes from DESIGN.md) + PEOPLE
   (anonymous, anatomy line) + HERO framing for full-bleed heroes (subject right, left half
   calm). Render size 1536×1024 (or 1024×1536), quality high. Files go to
   `src/assets/photos/<slug>.(png|jpg|webp)`; `src/data/photos.ts` maps slug → alt text,
   crop (`position`), the monitor-style label over it, and the hero's boxes (image pixels,
   placed by hand after the image exists). A missing file falls back to the slot's SVG.
2. **Honesty rules for photos** (Truth outranks look, web/CLAUDE.md §1):
   - each is labelled a generated illustration where it appears (hero and Get started on
     the image, the capability cards in one note, the privacy photo in its caption);
   - labels and boxes over a photo are the site's, in the format `office_monitor.py --show`
     draws (not rows of the log), never presented as a detection on that image; no camera
     id or live dot over a photo;
   - no identifiable faces, nobody looking into the camera, no CCTV look (PRODUCT.md
     anti-reference "surveillance marketing");
   - post-render gate before saving: hands and fingers, no text or numbers, no faces.
3. **Illustrations** are SVG drawn in the monitor's vocabulary: COCO-17 skeletons
   (`src/lib/poses.ts`, joined by `SKELETON` from `office/perception.py`), tracker boxes
   coloured by posture, `P3 sitting | working` labels, thin yellow object boxes named by
   COCO class, the amber sit-down/stand-up flash. Compose them in `Motif.astro`. Every
   illustration that says "drawn the way `office_monitor.py --show` labels people" must
   only show what `draw()` draws.
4. **The dashboard shot** and the **OG image**: see the `brand-assets` skill.

Checks: labels never collide (screenshot each motif at 1440 and 390 px); text in SVG
≥ 11 units; decorative SVG is `aria-hidden`; no raster over 400 KB (`npm run gate`).
Photos go through `astro:assets` `<Image>` (WebP, `widths`, `sizes`, `alt`); the gate
needs a non-empty `alt` on every `<img>`, decorative backgrounds included.
