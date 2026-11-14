---
name: compliance
description: Claims, licence and privacy compliance for web/ - dataset licences (MM-Office non-commercial, MEVA, EgoHands, COCO-Hand, HaGRID, Ultralytics), what the site may and may not promise about monitoring people, and the transparency note. Replaces alpha.web's legal-compliance (German insurance advertising law) for this project.
---

# compliance – web/

alpha.web's `legal-compliance` checks German insurance advertising law (UWG, §34d
GewO, …). Those rules do not apply here. What does:

## 1. Licences (state them, never resolve them for the reader)
- MM-Office: non-commercial research use (`fetch_mm_office.py`).
- MEVA: public; trained the committed `models/skeleton_tcn.pt`.
- README: MediaPipe Apache-2.0, SSDlite (torchvision) BSD-3-Clause, COCO-Hand and HaGRID
  "under their own respective licences"; EgoHands citation (Bambach et al., ICCV 2015).
- Ultralytics library and YOLO11 weights: their own licence; the repository states none.
- The repository has no LICENSE file: never call the project "open source".

## 2. Monitoring people
- Never imply identification: ids are per-video tracks.
- Never imply consent is unnecessary. The site carries the note "It still watches
  people. Tell the people in the room, and check the rules where you run it." Keep it.
- No accuracy promise beyond the measured scores; no "real-time" claim for the office
  monitor (no live fps was recorded).
- Privacy claims must match the code: what is written by default, which flags write
  more (`--save-video`, `--save-tracks`), `serve_dashboard.py` on 127.0.0.1, read-only.

## 3. Personal data on the site
No personal names, e-mail addresses or phone numbers beyond the repository owner's
public GitHub URL; no third-party maintainer contacts copied from the README.

The `compliance-agent` runs this as a checklist; the `fact-verifier` covers the numbers.
