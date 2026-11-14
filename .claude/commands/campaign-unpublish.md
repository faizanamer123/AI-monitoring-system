---
name: campaign-unpublish
description: Correct, edit or remove a published post with social-publisher's edit and unpublish flow; every change on a platform only after the user confirms it
argument-hint: <package id> --channel <channel> [--correct | --remove]
---

Dropped from alpha.web: the Meta Graph DELETE command with `--all-posts` and `--yes`;
there is no batch delete and no way to skip the confirmation here.

Arguments: `$ARGUMENTS`

1. **Find the live post.** Read `## Publish log` in `web/meta/social/packages/<id>.md`;
   list the live URLs for the channel. None: nothing to do.

2. **Why?** If neither flag is given, ask: a correction (a number or claim changed or
   was wrong) or a removal (the post shows a person, identifies someone, breaks a rule,
   or leaks a secret).

3. **Leaked secret first.** If a token or key is visible anywhere, the user revokes it
   on the platform before anything else. Do not repeat it in the conversation.

4. **Correction.** Run `post-from-brief --recheck <post file>` for the corrected claim,
   then `social-publisher --edit <id> --channel <channel>`. Where the platform allows
   edits (Mastodon, LinkedIn, Dev.to, Medium, YouTube, GitHub, a Reddit body) it prepares
   the edited text; where it doesn't (Bluesky, Reddit titles, X on most tiers, Hacker
   News after the edit window) it prepares a reply starting "Correction:". Once people
   have replied, correct visibly; never delete silently.

5. **Removal.** `social-publisher --unpublish <id> --channel <channel>` prepares the steps.
   The user deletes on the platform, or, after a yes for that one post, the API delete
   runs here (Mastodon, Bluesky, Dev.to, a GitHub draft). Hacker News after the edit
   window and Reddit threads with comments can only be hidden by moderators: say so.

6. **Log and report.** A publish-log row (`edited`, `corrected` or `deleted`, when, by
   whom); report what changed and what still waits for the user.
