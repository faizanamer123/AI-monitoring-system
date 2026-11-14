---
name: social-campaign-planning
description: Planning knowledge for this project's social campaigns - five goals (aware, try, evaluate, feedback, correct), campaign types and their 1–3 week sequences, a channel x goal format matrix, timing without invented data, first posts on a channel, and success signals that can actually be measured (GitHub stars, forks, clones, views and referrers; native platform counts; site visits are NOT measured, there is no analytics tool). Read by social-campaign-planner and post-from-brief. Adapted from alpha.web's social-campaign-planning (insurance objectives with EUR KPIs, German posting-time tables, 5-slot channel intros, UWG/VVG hooks).
---

# social-campaign-planning – this project

alpha.web planned insurance campaigns around seven ad objectives with cost-per-lead
targets and a 5-slot channel introduction. A public code repository has no leads, no ad
budget and no sales funnel. What it has: people who might run it, people who might
trust or question its numbers, and a small number of signals that can be counted.

## 1. Goals (pick one primary per campaign)

| Goal | Means | Typical channels | Signal you can count |
|---|---|---|---|
| `aware` | Readers learn it exists and what it keeps (events, not video) | LinkedIn, X, Bluesky, Mastodon | native impressions and reactions |
| `try` | Someone opens the dashboard with sample data or clones the branch | Show HN, r/computervision, GitHub release | GitHub clones, views and referrers; stars and forks |
| `evaluate` | Researchers read how it was scored and where it fails | r/MachineLearning, Dev.to/Medium, LinkedIn | comments that engage with method; long-form reads (Dev.to/Medium stats) |
| `feedback` | Real questions, bug reports, data offers | Show HN, Reddit, GitHub issues | issues and discussion threads opened; answered questions |
| `correct` | A number or claim changed; earlier posts are put right | every channel that carried the old claim | every affected post corrected (count of open corrections = 0) |

## 2. Campaign types and sequences

Days are counted from day 1 (the first public post). Day 0 is preparation.

**Launch** (website + dashboard, 2–3 weeks)
- Day 0: branch pushed, site deployed and SITE_URL confirmed, README matches the site,
  every draft checked, baseline signals recorded (§5).
- Day 1: GitHub release notes (the canonical text), then Show HN with the author's first
  comment, on a day the author can answer comments for several hours.
- Day 1–2: LinkedIn (privacy stance + one result); one short post on X / Bluesky / Mastodon.
- Day 3–5: r/computervision project post (method, results, limits, images without people).
- Week 2: long-form on Dev.to or Medium ("how it was scored, what F1 0.447 does and does
  not mean"); r/MachineLearning only if its rules allow and the long-form exists.
- Week 2–3: YouTube demo and cut-downs (`social-video-craft`); a recap post answering the
  questions people actually asked.

**Release** (a feature such as the skeleton model or `--hands`, 1–2 weeks): release notes,
one short post per active channel, one long-form or Reddit post if the change has a
scored result. No Show HN for minor updates (HN rule).

**Result** (a new scored number, 1 week): the number with dataset, setting and catch on
every active short channel; the method on one long channel.

**Correction** (same day as the change in `facts.ts`): list every published post that
used the old claim (packages' publish logs), correct each one (`social-publisher` edit
flow), post a short visible correction where people replied.

Spacing: never the same text on every channel on the same day; at most one Reddit post
per week per subreddit; HN and Reddit only when someone can stay to answer.

## 3. Channel x goal: format

| Channel | aware | try | evaluate | feedback |
|---|---|---|---|---|
| GitHub Release | – | release notes with run commands | link to the scored results | "open an issue" line |
| Show HN | – | title + repo/site link + first comment | first comment names what is unmeasured | stay in the thread |
| r/computervision | – | project post, screenshots | results table + limits | questions at the end |
| r/MachineLearning | – | – | `[P]` post on the evaluation | method questions |
| LinkedIn | text + dashboard screenshot | link to Get started | one result with its catch | – |
| X / Bluesky / Mastodon | one claim + catch + link | link to the dashboard sample | short thread (≤ 4) | – |
| Dev.to / Medium | – | walkthrough | full method and failures | comments |
| YouTube | demo | demo + description commands | – | comments |

## 4. Timing

No posting-time data has been measured for this project, and none is invented here.
Rules instead: HN and Reddit go out when the author has the next several hours free;
LinkedIn and long-form on a working day; everything else whenever it is ready. The plan
names a time as a default only, and the publish log records the real time so a later
campaign can compare.

## 5. Measuring

| Signal | Where | Window / access |
|---|---|---|
| Stars, forks, watchers | repository page | public, any time |
| Clones, views, top referrers | GitHub Insights → Traffic (or the REST traffic endpoints) | last 14 days only; needs push access |
| Issues and discussions opened | repository | public |
| HN points and comments, Reddit votes and comments | the thread | public |
| Impressions, reactions, link clicks | each platform's own analytics | the account owner |
| Site visits | **not measured** | there is no analytics tool |

- Record a baseline on day 0 and a snapshot at least every 14 days (GitHub keeps 14).
- No targets on the first campaign: it sets the baseline. Later targets are relative.
- No UTM parameters: nothing on the site reads them.
- Adding analytics is a website change and touches PRODUCT.md principle 2 ("the site
  keeps nothing either"). It is the user's decision, never a planner default.

## 6. First post on a channel

alpha.web's 5-slot intro (who we are, mission, trust ratings) does not apply. Instead:
- Show HN is spent once per substantive release; plan it, don't test with it.
- Reddit: read the rules first, and the account should have taken part in the subreddit
  before posting its own project (many subs check).
- The first LinkedIn, X, Bluesky or Mastodon post says what the monitor writes instead of
  video and that it never identifies anyone, before any score.

## 7. Compliance

The `compliance` skill and the never-post list in `social-channels` apply to every post.
Social-specific: posts that suggest running it in a room carry "Tell the people in the
room, and check the rules where you run it."; posts addressed to clients promise no
commercial deployment, support or pricing unless the user writes it.
