---
name: deploy-check
description: >-
  The pre-deploy check for web/ before it goes to any host. It runs the full gate on a
  root build with SITE_URL, the server tests, a secret scan (file names and key patterns
  in git-tracked files, plus the files about to be committed and web/dist; env files are
  never opened and matched values never printed), SITE_URL/BASE_PATH in the built pages,
  the OG image, the open before-publish items in web/meta/LEGAL.md, and that web/ is
  committed and pushed. It reports DEPLOY-READY or a list of fixes, and changes nothing
  except web/dist. Adapted from alpha.web's deploy-check (build, Playwright, SEO/A11y
  audits, Lighthouse, umlaut check, robots/sitemap). The German umlaut check and
  Lighthouse are dropped: this site is English and the gate measures its rules.
---

Pre-deploy check. Run each step from the repository root and quote the command with its
result. Each step is PASS, FAIL or NOT CHECKED (with the reason). Install nothing,
upload nothing and commit nothing. Never open an env file (`.env`, `*.env`, `.env.*`,
`env/.env`, `.envrc`; a deny rule blocks them), and never print a matched secret.

## 0. Target

Ask for `SITE_URL` (origin only: `https://<host>`, no path) and `BASE_PATH` (`/`, or
`/<sub>/` for a sub-path such as GitHub Pages). Without `SITE_URL` the pages carry no
canonical, `og:url` or `og:image`, so social cards have no picture: that is a FAIL.

## 1. Gate on a root build

```bash
cd web && SITE_URL=<origin> npm run build && npm test && npm run check && npm run gate; cd ..
```
Quote the `gate:` summary line. PASS only if every exit code is 0. The gate resolves
links with `dist/` as the root, so it always runs on this root build; a sub-path build
is checked in step 4.

## 2. Server tests

```bash
.venv/bin/python -m pytest tests/test_serve_dashboard.py -q
```
If the result is `No module named pytest`, mark the step NOT CHECKED. Tell the user the
install command (`.venv/bin/python -m pip install pytest pytest-timeout`) and run it only
after their yes.

## 3. No secrets in what gets published

```bash
# a) suspicious file NAMES among tracked files (only .env.example, a keyless template, is allowed)
git ls-files | grep -i -E '(^|/)(\.env(\.[^/]*)?|[^/]*\.env|\.envrc|id_(rsa|dsa|ecdsa|ed25519)|[^/]*\.(pem|key|p12|pfx|jks|keystore)|credentials[^/]*|secrets?\.(json|ya?ml|toml))$'
# b) key PATTERNS in tracked files: file names only (-l), env files excluded by pathspec
git grep -I -l -E \
  -e '(^|[^A-Za-z0-9])sk-(proj-|ant-)?[A-Za-z0-9_-]{32,}' -e 'AKIA[0-9A-Z]{16}' \
  -e 'gh[pousr]_[A-Za-z0-9]{36,}' -e 'github_pat_[A-Za-z0-9_]{40,}' -e 'xox[abprs]-[A-Za-z0-9-]{10,}' \
  -e 'AIza[0-9A-Za-z_-]{35}' -e 'BEGIN [A-Z ]*PRIVATE KEY' \
  -- . ':(exclude,glob)**/.env' ':(exclude,glob)**/.env.*' ':(exclude,glob)**/*.env' ':(exclude,glob)**/.envrc'
# c) the published files themselves
find web/dist \( -name '.env*' -o -name '*.env' -o -name '.envrc' -o -name '*.pem' -o -name '*.key' -o -name 'id_*' \) -print
grep -r -l -E -e '(^|[^A-Za-z0-9])sk-(proj-|ant-)?[A-Za-z0-9_-]{32,}' -e 'AKIA[0-9A-Z]{16}' \
  -e 'gh[pousr]_[A-Za-z0-9]{36,}' -e 'AIza[0-9A-Za-z_-]{35}' -e 'BEGIN [A-Z ]*PRIVATE KEY' web/dist
# d) env variable NAMES the build can inline into pages (values are never printed)
grep -r -h -o -E 'import\.meta\.env\.[A-Z_]+' web/src | sort -u
#    expected: Astro's own (BASE_URL, SITE, MODE, DEV, PROD) and PUBLIC_*; for any other name,
#    check where it is rendered: a static build bakes values into HTML, so a secret there is a FAIL
```
- Empty output from a), b) and c) means PASS.
- If `git status` shows untracked files that are about to be committed (today: all of
  `web/` and `.claude/`), run a) and b) again with `git ls-files --others
  --exclude-standard` and `git grep --untracked`. Ignored files, every env file among
  them, are still never read.
- Optional, low confidence: assignments such as `TOKEN = "..."` can be listed by name
  only with `git grep -n -o -E '[A-Za-z_]*(KEY|SECRET|TOKEN|PASSWORD)["'"'"']?[[:space:]]*[:=]'`.
  Known false positives are design-token paths and storage-key names in the vendored
  `.claude/skills/*/scripts/`.
- On a hit, report the file name and which pattern matched. Never print the line. The
  user checks it. A real key that was ever committed must be **rotated** first, because
  deleting the file does not remove it from history.

## 4. SITE_URL and BASE_PATH in the build

```bash
grep -o '<link rel="canonical" href="[^"]*"' web/dist/index.html          # = SITE_URL + BASE_PATH
grep -o '<meta property="og:image" content="[^"]*"' web/dist/index.html   # = SITE_URL + BASE_PATH + og.jpg
```
If `BASE_PATH` is not `/`, rebuild with it (this is the build to upload), repeat the two
lines, and check that every root-relative link carries the prefix (empty output = PASS):
```bash
cd web && SITE_URL=<origin> BASE_PATH=<path> npm run build && cd ..
grep -r -o -h -E '(href|src)="/[^"]*"' --include='*.html' web/dist | grep -v -F '"<path>' | sort -u
```
The dashboard's `/api/` calls are in JavaScript, not in `href`, and are root-absolute by
design (url-routing skill). After a sub-path build, rebuild without `BASE_PATH` before
using `serve_dashboard.py` locally.

## 5. OG image

```bash
file web/public/og.jpg                                   # JPEG ... 1200x630
ls -l web/dist/og.jpg
git ls-files --error-unmatch web/public/og.jpg           # committed, so a fresh clone builds the same card
```
If the hero shows a generated photo, the OG image must show the "Generated illustration"
label too (COMPLIANCE.md finding 9; brand-assets skill).

## 6. Legal and compliance notes

```bash
test -f web/meta/LEGAL.md || echo "no LEGAL.md"
grep -n -E '\|[[:space:]]*before-publish[[:space:]]*\|[[:space:]]*open[[:space:]]*\|[[:space:]]*$' web/meta/LEGAL.md
grep -n -E '^- Commercial:' web/meta/LEGAL.md        # if "yes": before-commercial-use rows count too
grep -n -E '^## Overall' web/meta/COMPLIANCE.md
```
- No `LEGAL.md`: FAIL; run the `legal-compliance-agent`.
- Any open `before-publish` row: FAIL. List each row's question. Only the user resolves
  it, and their decision is recorded in `LEGAL.md`.
- `LEGAL.md` is older than the last change to `requirements.txt`, `web/package.json`,
  committed weights or `web/src/assets/photos/`: FAIL (stale); re-run the agent.
- COMPLIANCE.md overall `FAIL`: FAIL; hand it to the `compliance-agent`.

## 7. Committed and pushed

```bash
git status --short serve_dashboard.py web/      # empty
git status -sb | head -1                        # no "ahead" or "behind"
```
The site tells readers to clone the branch, so what it describes must be in the remote.

## Result

A table: `# | check | command | result | status`. Write **DEPLOY-READY** only when every
step is PASS, or a NOT CHECKED step was explicitly accepted by the user in this
conversation. Otherwise list the fixes and who does them:
- gate → `quality-gate-agent`;
- wording → `compliance-agent`;
- legal decisions → the user, with `legal-compliance-agent`;
- secrets → the user (rotate the key);
- server or host → `vserver-operator` (own server) or the `static-deploy` skill
  (GitHub Pages).

Optional, not part of readiness: `/test-mobile`, `/seo-audit`.
