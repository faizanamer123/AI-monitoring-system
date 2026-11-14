---
name: campaign-publish
description: Package checked posts for publishing (the default; the user posts) and publish, draft or schedule each one only after the user confirms that post on that channel, via social-publisher
argument-hint: <post id | campaign slug> [--channel a,b] [--mode package|draft|publish|schedule]
---

Dropped from alpha.web: the Meta Graph API publisher, SFTP staging and cleanup on the live
site, the vault bootstrap and token refresh; the default here is a package the user posts
from.

Arguments: `$ARGUMENTS`

1. **Prepare.** Start the `social-publisher` agent with the target and flags. It runs the
   pre-publish gate (`social-publish` skill §4), writes
   `web/meta/social/packages/<id>.md` and returns READY / NOT READY per channel with the
   confirmation questions. It does not publish as a subagent.

2. **Confirm in this conversation, one post and channel at a time.** Show the final
   text, media, alt text, link and mode, then ask: "Publish post `<id>` on `<channel>`
   now as `<mode>`? (yes/no)". A yes covers that one item only. Anything else is a no.

3. **Act on a yes.**
   - `package`: the user posts it. Ask for the live URL, check it answers 200, add the
     publish-log row (`by: user`).
   - `draft` / `publish` / `schedule` (Mastodon, Bluesky, Dev.to, GitHub draft releases
     only): follow `social-publisher` Phase 4–5 and `social-publish` §3 and §6 here:
     presence check of the environment variable without printing it, auth header through
     a file descriptor, an idempotency key where available, one send, verify, log.
     Missing variable: ask the user to export it in their shell. Never open, read, print,
     copy or edit an env file (`.env`, `*.env`, `env/.env`, `.envrc`).
   - Hacker News, Reddit, LinkedIn, X, YouTube and Medium are always posted by the user.

4. **Report** per channel: published / drafted / scheduled with URL, NOT READY with the
   reason, or waiting for the user.

Never: treat "publish the campaign" as a yes for every post, retry a failed post unasked,
schedule with cron or other local tools, or put a token in a command, file or message.
