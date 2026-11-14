---
name: social-brief
description: Define this project's social channels and voice in web/meta/SOCIAL.md (social-media-definer), or, given a post brief, draft ready-to-post copy per channel (post-from-brief)
argument-hint: [--force] | "<post brief>" [--channels a,b] [--campaign <slug>] [--angle developer|researcher|facilities|client]
---

alpha.web's `/social-brief` only generated a site's SOCIAL_BRIEF.json; here it also takes a
post brief, because this project has no separate post command.

Arguments: `$ARGUMENTS`

1. **Mode.** No text, or only `--force`: channels mode. Quoted text: post mode.

2. **Channels mode.**
   1. Ask the user first (the agent cannot ask as a subagent): which accounts exist or
      are wanted per channel (a handle only if they want it recorded; no names or
      e-mails), "I" or "we", whether the site is deployed and at which `SITE_URL`,
      whether they have read each subreddit's current rules, whether API posting is
      wanted anywhere.
   2. Start the `social-media-definer` agent with those answers (and `--force` if given).
   3. Relay its report: FRESH or the new revision, channels active / candidate / not
      used, the claims bank size, every `ASK USER` left. Answers → run it again.
   4. `web/meta/BRIEF.md` still lists social media as out of scope: offer a dated line
      for `web/meta/FEEDBACK.md`; write it only if the user says so.

3. **Post mode.**
   1. `web/meta/SOCIAL.md` missing: run channels mode first.
   2. Start the `post-from-brief` agent with the brief and the flags.
   3. Relay: the post file, its status, drafted and blocked channels with reasons, the
      image slots to produce, open questions.
   4. Next steps: `/campaign-overlay <post id>` for images, `/campaign-add-video` for a
      demo, `/campaign-publish <post id>` to package and publish.

Never: post, schedule, create accounts, contact anyone, or write outside
`web/meta/SOCIAL.md` and `web/meta/social/`.
