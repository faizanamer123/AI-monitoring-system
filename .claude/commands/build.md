---
name: build
description: Build the website in web/ (npm install if needed, then astro build) and check the routes
---

1. `cd web`; if `node_modules/` is missing, `npm install`.
2. `npx astro build`.
3. Check `dist/` holds `index.html`, `get-started/index.html`, `dashboard/index.html` and `llms.txt`.
4. On errors, hand them to the `astro-architect` agent with the build output.
