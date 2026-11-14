---
name: campaign
description: Plan a social campaign (launch, release, result or correction) into web/meta/social/campaigns/<slug>.md with social-campaign-planner, then optionally draft every post with post-from-brief
argument-hint: "<what is happening>" [--type launch|release|result|correction] [--start YYYY-MM-DD] [--channels a,b]
---

Dropped from alpha.web: intro-mode detection, editing `social.json` to add channels and
`campaign:check` schema validation; channels come from `web/meta/SOCIAL.md` and there is
no campaign.json.

Arguments: `$ARGUMENTS`

1. **Pre-check.** `web/meta/SOCIAL.md` exists and has at least one `active` channel;
   otherwise run `/social-brief` first and stop.

2. **Ask the user before planning** (the planner cannot ask as a subagent): start date;
   which days they can stay with Hacker News or Reddit threads for several hours;
   whether the site is deployed; whether a demo video is wanted.

3. **Start the `social-campaign-planner` agent** with the request, the answers and the
   flags.

4. **Relay** its report: the campaign file, type and goal, dates, posts per channel, the
   readiness gate (what blocks which post: unpushed `web/` and `serve_dashboard.py`, no
   confirmed `SITE_URL`, README out of step), assets to produce, signals to record on
   day 0. Say plainly that site visits are not measured.

5. **Offer drafting.** "Draft all N posts now?" On yes, run `post-from-brief` once per
   row of the posts table, one after another (each sets its own `Draft` cell), with
   `--campaign <slug>` and the row's brief. Relay the statuses.

6. **Next steps:** `/campaign-overlay`, `/campaign-add-video`, `/campaign-publish`.

Never: publish, schedule, push, tag, deploy or add analytics; those are the user's calls.
