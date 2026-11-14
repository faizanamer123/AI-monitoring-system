---
name: test-mobile
description: Mobile check of web/ - screenshots and overflow at 320, 390 and 768 px via the playwright-tester agent
---

1. `cd web && npx astro build && npx astro preview`.
2. Start `playwright-tester` for viewports 320×640, 390×844 and 768×1024,
   on `/`, `/get-started/`, `/dashboard/?sample`: no horizontal overflow, no clipped
   text, menu works, the capability selector scrolls horizontally, the setup check can
   be completed by keyboard.
3. Failures go to `astro-architect` with the screenshot path.
