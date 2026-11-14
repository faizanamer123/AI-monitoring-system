---
name: campaign-overlay
description: Produce a post's image slots - cards that put one claim with its dataset and catch over a real site visual (dashboard with sample data, results, day timeline) - via social-image-producer, and thumbnail slots (video thumbnail, Dev.to cover, GitHub social preview) via thumbnail-designer, both following the social-image-craft skill
argument-hint: <post id | campaign slug> [slot]
---

Dropped from alpha.web: diffusion backgrounds (`/campaign-images`), Remotion text
overlays on generated pictures, pill layouts and logo stamping; cards here are rendered
from the real site, so nothing shown is a mock-up.

Arguments: `$ARGUMENTS`

1. **Read the slots.** `## Image slots` in `web/meta/social/posts/<id>.md` (or in every
   post of the campaign). Each slot names a layout, a visual, the claim with dataset and
   catch, the formats and the alt text (`post-from-brief` step 6). A slot missing any of
   these goes back to `post-from-brief`; do not fill it in here.

2. **Post cards.** Start the `social-image-producer` agent with the post id(s) and the
   slots. It writes a job, renders with `social-image-craft`'s `render.mjs` into
   `web/meta/social/images/<campaign or post id>/`, and returns the manifest.

3. **Thumbnails.** Slots with the formats `video`, `github` or `devto` go to the
   `thumbnail-designer` agent (output in `web/meta/thumbnails/`). `web/public/og.jpg`
   stays with `og-image-designer` and is never overwritten here.

4. **Check what came back** (look at every image):
   - every 3-decimal number on a card is in `facts.ts` (the manifest lists the facts
     used), with its dataset and catch on the same card;
   - "Sample data" / "Generated illustration" / "Example" labels where they apply;
   - no real people, no dataset frames; legible at a quarter of the size; under 1 MB.

5. **Record.** Update only the path and status cells of those slots in the post file;
   the drafts stay `post-from-brief`'s.

6. **Report** the files with sizes and any slot that failed, with the reason.

Never write into `web/src` or `web/public`, and never post the images anywhere.
