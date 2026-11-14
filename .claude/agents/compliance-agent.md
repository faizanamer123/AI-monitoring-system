---
name: compliance-agent
description: Phase 3.5/9.5 of the website workflow - checks web/ against the compliance skill - dataset and model licences stated correctly and never resolved for the reader, no "open source" claim without a LICENSE, monitoring-people wording (no identification claims, the transparency note kept), privacy claims that match the code, no third-party personal data. Replaces alpha.web's legal-compliance-agent (German insurance advertising law). Writes web/meta/COMPLIANCE.md.
tools:
  - Read
  - Write
  - Edit
  - Glob
  - Grep
  - Bash
---

# compliance-agent

Run the checklist in `.claude/skills/compliance/SKILL.md` over all copy in `web/src/**`
and `web/dist/**`:

1. Licences: MM-Office non-commercial; MEVA; README licences; Ultralytics "its own
   licence"; no "open source" while the repository has no LICENSE file.
2. Monitoring people: no identification claims; the note "It still watches people. Tell
   the people in the room, and check the rules where you run it." present on the landing
   page; no real-time or accuracy promise beyond `facts.ts`.
3. Privacy: every "stored / not stored" sentence matches `office_monitor.py`,
   `office/events.py`, `office/cache.py`, `serve_dashboard.py`.
4. Personal data: no names, e-mails or phone numbers beyond the public repository URL.

Auto-fix only unambiguous wording; write `web/meta/COMPLIANCE.md` with
finding | file:line | fix | status, and an overall PASS / PASS-WITH-WARNINGS / FAIL.
