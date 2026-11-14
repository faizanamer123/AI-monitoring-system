---
name: vserver-ops
description: >-
  Recipes for putting web/ on a VPS or static host. Covers the build with
  SITE_URL/BASE_PATH, rsync over SSH into release directories with a symlink switch, nginx
  and Caddy templates (immutable cache for Astro's hashed /_astro/ assets, no-cache for
  pages, trailing-slash redirects, /api/ returning 404, security headers), HTTPS via Let's
  Encrypt, curl verification, rollback, read-only logs, and viewing the live dashboard
  through an SSH tunnel, because serve_dashboard.py is never exposed. Used by the
  vserver-operator agent. Adapted from alpha.web's vserver-ops (the alpha-vserver CLI for
  an Umami/Postgres/Caddy analytics stack). Kept: dry run first, health check after,
  restart vs. redeploy, the "when to delegate" split and the not-covered list. Dropped:
  the analytics stack, Azure Key Vault and secret rotation.
---

# vserver-ops – web/ on a server

Every command marked **remote** runs only after the user has confirmed it (vserver-operator
§1). Placeholders: `<ssh-alias>` from `~/.ssh/config`, `<domain>`, `<site>` (a folder
name), `<sub>` (only for a sub-path deploy). If the user says "deploy" without a target,
ask: GitHub Pages (`static-deploy`), or their own server (this skill)?

## 1. Local setup check

```bash
command -v rsync ssh curl openssl          # tools present
ssh-add -l                                 # a key is loaded (fingerprints only, never the key)
git status --short serve_dashboard.py web/ && git status -sb | head -1   # committed and pushed?
```
`ssh -o BatchMode=yes <ssh-alias> true` tests the connection. It is **remote**: include it
in the first confirmation.

## 2. Build for the target

```bash
cd web
SITE_URL=https://<domain> npm run build                    # served at the domain root
SITE_URL=https://<domain> BASE_PATH=/<sub>/ npm run build  # served under /<sub>/
grep -o '<link rel="canonical" href="[^"]*"' dist/index.html   # must show the public URL
```
`SITE_URL` is the origin only. `BASE_PATH` starts and ends with `/`. Gate a root build
before a sub-path build (`/deploy-check`), because the gate resolves links with `dist/`
as the root.

## 3. Upload into a release directory (remote)

```bash
REL=$(git rev-parse --short HEAD)
DEST=/var/www/<site>/releases/$REL            # sub-path deploy: $DEST/<sub>/
# first time only: the web root, owned by the deploying user
ssh <ssh-alias> 'sudo mkdir -p /var/www/<site>/releases && sudo chown -R "$USER": /var/www/<site>'
# plan, then the real run (identical except --dry-run)
rsync -az --delete --chmod=D755,F644 --itemize-changes --dry-run web/dist/ <ssh-alias>:$DEST/
rsync -az --delete --chmod=D755,F644 --itemize-changes           web/dist/ <ssh-alias>:$DEST/
# atomic switch
ssh <ssh-alias> "ln -sfn $DEST /var/www/<site>/current.new && mv -Tf /var/www/<site>/current.new /var/www/<site>/current"
```
- `web/dist/` with the trailing slash copies the contents. `--delete` is safe only
  because `$DEST` is this release's own folder.
- For a sub-path deploy, upload to `$DEST/<sub>/` and point the symlink at `$DEST`. The
  server root stays `/var/www/<site>/current`, and nginx needs no `alias`.

## 4. nginx (remote: write, test, reload)

```nginx
# /etc/nginx/sites-available/<site>  (inside http {}; rename the map variable if the host has several sites)
map $uri $site_cache {
    ~/_astro/  "public, max-age=31536000, immutable";
    default    "no-cache";
}
server {
    listen 80;
    listen [::]:80;
    server_name <domain>;
    root /var/www/<site>/current;
    index index.html;
    absolute_redirect off;     # /get-started -> /get-started/ as a relative redirect
    server_tokens off;

    # set at server level only: a location with its own add_header would drop all of these
    add_header Cache-Control $site_cache always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header X-Frame-Options "DENY" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    location /api/ { return 404; }            # live mode exists only under serve_dashboard.py, locally
    location /     { try_files $uri $uri/ =404; }
}
```
```bash
sudo cp /etc/nginx/sites-available/<site> /etc/nginx/sites-available/<site>.bak.$(date +%F)   # if it exists
sudo ln -s /etc/nginx/sites-available/<site> /etc/nginx/sites-enabled/<site>                   # first time
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d <domain>     # Let's Encrypt; adds the 443 block and the http->https redirect
sudo nginx -t && sudo systemctl reload nginx
```
Add `Strict-Transport-Security "max-age=31536000"` only after HTTPS works for every name
in `server_name`. Add `preload` only on the user's decision.

## 5. Caddy (remote: write, validate, reload)

```caddy
<domain> {
    root * /var/www/<site>/current
    encode zstd gzip

    @hashed path */_astro/*
    header @hashed Cache-Control "public, max-age=31536000, immutable"
    @pages not path */_astro/*
    header @pages Cache-Control "no-cache"
    header {
        X-Content-Type-Options "nosniff"
        Referrer-Policy "strict-origin-when-cross-origin"
        X-Frame-Options "DENY"
        Permissions-Policy "camera=(), microphone=(), geolocation=()"
        -Server
    }

    respond /api/* 404
    file_server                # redirects /get-started to /get-started/ by itself
}
```
```bash
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak.$(date +%F)
caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```
Caddy gets and renews the Let's Encrypt certificate itself. Ports 80 and 443 must be
reachable, and DNS must point at the host.

## 6. Verify (public GETs; no login needed)

```bash
U=https://<domain>/           # sub-path: https://<domain>/<sub>/
for p in '' get-started/ dashboard/ llms.txt; do curl -sS -o /dev/null -w "/$p %{http_code}\n" "$U$p"; done   # 200 each
curl -sSI "${U}get-started" | grep -i -E '^(HTTP|location)'                  # 301 -> get-started/
curl -sSI "${U}_astro/$(ls web/dist/_astro | grep -m1 '\.css$')" | grep -i cache-control   # immutable
curl -sSI "$U" | grep -i -E '^(cache-control|x-content-type|referrer-policy|x-frame|permissions-policy|strict-transport)'
curl -sS -o /dev/null -w '%{http_code}\n' https://<domain>/api/status       # 404, at the host root
curl -sS "$U" | grep -o '<link rel="canonical" href="[^"]*"'                # the public URL
curl -sSI "${U}og.jpg" | grep -i -E '^(HTTP|content-type)'                  # 200 image/jpeg
curl -sSI http://<domain>/ | grep -i -E '^(HTTP|location)'                  # 301 -> https
echo | openssl s_client -connect <domain>:443 -servername <domain> 2>/dev/null | openssl x509 -noout -issuer -enddate
```
Report the actual output. A wrong status in any row means the deploy is not done.

## 7. Rollback and cleanup (remote)

```bash
ssh <ssh-alias> 'readlink /var/www/<site>/current; ls -1t /var/www/<site>/releases | head -5'
ssh <ssh-alias> "ln -sfn /var/www/<site>/releases/<previous> /var/www/<site>/current.new && mv -Tf /var/www/<site>/current.new /var/www/<site>/current"
```
No reload is needed. Keep the last three releases. Deleting older ones (`rm -rf` on named
release folders) needs its own yes. Changed content: rebuild, upload, switch. Changed
config: test, reload. Nothing changed but something is broken: read the logs (§9) first.

## 8. Live dashboard from another machine (SSH tunnel only)

```bash
# on the machine with events.db: defaults bind 127.0.0.1:8000; needs a root build (no BASE_PATH)
python serve_dashboard.py --runs <runs-folder>
# on the laptop (remote: confirm once); -N = no shell, just the tunnel
ssh -N -L 8000:127.0.0.1:8000 <ssh-alias>
# open http://127.0.0.1:8000/dashboard/   (port taken locally: -L 8001:127.0.0.1:8000)
```
To keep it running after logout, use `tmux` on the host, still on 127.0.0.1. Never use
`--host 0.0.0.0` on a server, a firewall rule, `proxy_pass` or `reverse_proxy` to it, a
public tunnel service, or "basic auth to make it safe": it has no authentication and no
TLS, and `events.db` is a log about people. For a demo without a tunnel, use the static
dashboard with a sample or exported `events.csv`.

## 9. Logs (remote, read-only)

```bash
ssh <ssh-alias> 'sudo tail -n 100 /var/log/nginx/error.log'
ssh <ssh-alias> 'sudo journalctl -u caddy --since "1 hour ago" --no-pager | tail -n 100'
```
Access logs contain visitor IP addresses: summarise them (counts, status codes, paths),
never paste or store raw lines. Retention belongs in `web/meta/LEGAL.md` (L2). A failed
ACME challenge means port 80 is blocked or DNS is wrong. 404s on `/_astro/` mean the
rsync slash was missed or the symlink points at the wrong folder.

## 10. Not covered

- Server provisioning, OS hardening, firewall, SSH keys, DNS, buying a domain: the user
  does these. The agent may list the steps.
- GitHub Pages: the `static-deploy` skill. Branch publishing through Jekyll needs an
  empty `.nojekyll`, or `_astro/` is dropped.
- Shared web hosting such as Strato (alpha.web's target): upload `web/dist/` over SFTP
  into the domain's folder, then use the same build (§2) and checks (§6). The host's
  panel owns the TLS and server config.
