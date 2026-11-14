---
name: campaign-images
description: Render the image slots of a post or a whole campaign as social cards (social-image-craft template, real site visuals, numbers from facts.ts with dataset and catch) with the social-image-producer agent; files land in web/meta/social/media/<post-id>/. Never posts.
argument-hint: <post id | campaign slug | "free brief"> [--only <slot>] [--channel a,b]
---

Adapted from alpha.web's `/campaign-images`, which made diffusion renders per post, switched
pipelines by OS and patched `campaign.json`. Here every image is an HTML card rendered
with Playwright from the real site, so nothing shown is a mock-up and no image model is
called.

Arguments: `$ARGUMENTS`

1. **Resolve the target.**
   - If `web/meta/social/posts/<arg>.md` exists: that post.
   - If `web/meta/social/campaigns/<arg>.md` exists: every post in its Posts table that
     has a post file.
   - If the argument is a quoted brief: ask the user once whether to run `/social-brief`
     first (recommended, because then the claims are fact-checked) or to render now from
     the site's own copy.
   - If nothing matches: STOP and list what exists (`web/meta/social/posts/`,
     `web/meta/social/campaigns/`).

2. **Check each post** (a failure stops that post, and the others go on):
   - it has a `## Image slots` table;
   - its `facts_hash` equals `git hash-object web/src/data/facts.ts`. If not, run
     `post-from-brief --recheck <file>` first, because a number may have changed.

3. **Build once.** Run `cd web && npm run build`, so captures show the current site.
   Start `npx astro preview --port 4321` only if a slot captures a page, and note its PID.

4. **Start the `social-image-producer` agent** with the post files, any `--only` or
   `--channel`, the preview URL, and this instruction: "Follow your agent file and the
   social-image-craft skill. Write only `web/meta/social/media/<post-id>/` and the slots'
   path and status cells. Never post."

5. **Stop the preview server** by its PID.

6. **Verify the output yourself.** Each `web/meta/social/media/<post-id>/manifest.json`
   exists. Every file it lists is on disk and at most 1 MB, and no entry has `overflow`
   items. Open at least one image in three with Read and check: no person, the label
   present ("Sample data", "Generated illustration", "Example"), and the numbers equal to
   the manifest's `facts`.

7. **Report to the user:** for each post, the slots rendered and blocked (with the
   reason), the file paths, sizes and channels, the numbers used with their dataset, any
   open warnings, and the next step, `/campaign-publish <post id>`. The user posts, after
   confirming each post on each channel.

## Re-render

`/campaign-images <post id> --only <slot>` renders one slot again; the other slots' files
and manifest entries stay. There is no FORCE variable.

## Not here

- Posting, uploading or calling a platform API: that is `/campaign-publish`, after the
  user confirms each post on each channel.
- Editing captions, claims, slots or alt text: that is `post-from-brief`.
- Images of people, recording or dataset frames, mock-ups, or the live dashboard with
  real runs.
- The repository preview and video thumbnails (`thumbnail-designer`) and `web/public/og.jpg`
  (`og-image-designer`).
- A slot already filled by `/campaign-overlay` (a plain section screenshot) is not
  rendered again unless the user asks. Each slot has one source.
