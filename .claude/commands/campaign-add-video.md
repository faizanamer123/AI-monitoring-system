---
name: campaign-add-video
description: Attach a finished demo video (the dashboard with sample data and/or an annotated --save-video clip with --blur-faces) to a post after the social-video-craft checks, then let post-from-brief wire it into the post's drafts
argument-hint: <post id> <video path> [--captions path.srt] [--channel a,b]
---

Dropped from alpha.web: registering Grok Imagine renders and patching campaign.json;
videos here are screen recordings of the project's own software, checked frame by frame.

Arguments: `$ARGUMENTS`

1. **Parse.** Post file `web/meta/social/posts/<id>.md` must exist. The video path is
   the user's file; never read anything in an env folder or an env file.

2. **Tools.** `ffprobe -hide_banner -version` and `ffmpeg -hide_banner -version` must
   exit 0. If they fail (a Homebrew library mismatch was seen on this machine), report it
   and stop; reinstalling software is the user's call.

3. **Checks** (`social-video-craft` skill §5), each with its result:
   - faces: extract one frame per second to the scratchpad and look at every frame;
     any unblurred real face is a FAIL with its timestamp;
   - personal data: usernames in prompts or paths, notifications, tabs, e-mails, tokens;
   - "sample data" visible in every dashboard frame;
   - numbers in the captions file are in `facts.ts` (the 3-decimal check from
     `post-from-brief` step 8), each with its dataset and catch;
   - duration, resolution and size against each channel's cut (§2);
   - an alt text or description exists.

4. **On a FAIL** stop and list what failed. Trimming or re-encoding is fine when the
   user asks, into a new file; never overwrite their original.

5. **On a pass** copy (not move) the video and captions to
   `web/meta/social/video/<id>/`, report the file sizes, and ask whether large files
   should be committed (the user decides). A thumbnail, if the post needs one, is a
   `video` slot for `/campaign-overlay`.

6. **Wire it in.** Start `post-from-brief --recheck <post file>` with the video path,
   the channels and the caption file, so it fills the video slot, the per-channel cut,
   the description or alt text, and re-runs its checks. Relay the post's new status.
