# Detecting talking, conversations, meetings and collaboration from office cameras (and optional microphones)

Research notes for Roomlog (local YOLO11-pose COCO-17 + ByteTrack, no audio today, no video kept by default). Current to November 2026. Vendor claims are labelled **[vendor claim]**. Points taken only from search-result snippets (page not fetched in full) are labelled **[snippet]**. This is research, not legal advice.

---

## 1. Visual talking detection without audio: mouth motion, active speaker detection (ASD), and headset/earbud calls

### Takeaway
Audio-visual ASD is close to saturated on the movie benchmark AVA-ActiveSpeaker (about 92–95.6% mAP). Those results depend on audio and on face crops of 64 px or wider. Visual-only "is this person talking" is much weaker: in the original AVA paper it scored 0.71 mAP against 0.82 audio-visual. It also drops sharply on small faces and in surveillance-style footage, and silent mouth movements (eating, yawning) fool it. For Roomlog this means a desk webcam about 0.5–1 m from the face can support a usable "mouth active" signal. A ceiling or corner IP camera several metres away mostly cannot. No published method detects "on a headset call" from video, so that has to be built from combined cues or taken from calendar/Teams presence.

### Cited Findings
**Benchmark and the cost of dropping audio**
- AVA-ActiveSpeaker has about 3.65 million human-labelled frames (about 38.5 hours of face tracks, roughly 40K face tracks from 160 videos). Its labels are "Not Speaking", "Speaking and Audible" and "Speaking but Not Audible". The original models sampled face tracks at 20 FPS and audio at 100 FPS — [Roth et al., AVA-ActiveSpeaker (ar5iv)](https://ar5iv.labs.arxiv.org/html/1901.01342)
- In the original AVA paper, visual-only models trailed audio-visual ones throughout:
  - Static model over 10 frames: auROC 0.82 visual-only vs 0.90 audio-visual.
  - GRU over 2 frames: auROC 0.86 vs 0.91.
  - ActivityNet challenge mAP: 0.711 (visual, GRU f2) vs 0.821 (audio-visual), and 0.412 vs 0.656 for a single static frame.
  - Source: [Roth et al. (ar5iv)](https://ar5iv.labs.arxiv.org/html/1901.01342)
- Face size matters even with audio. Balanced accuracy by face width (small <64 px / medium 64–128 px / large ≥128 px):
  - Visual-only GRU f2: 74.5% / 81.3% / 84.2%.
  - Audio-visual GRU f2: 78.7% / 87.1% / 89.4%.
  - Source: [Roth et al. (ar5iv)](https://ar5iv.labs.arxiv.org/html/1901.01342)
- The AVA paper notes that silent mouth movements such as yawning or eating can fool visual-only models — [AVA-ActiveSpeaker paper](https://arxiv.org/pdf/1901.01342v1.pdf) **[snippet]**. ASDNet (93.5% mAP) argues that audio-visual integration is crucial because visual-only approaches are confused by facial motion unrelated to speech — [ASDNet](https://export.arxiv.org/pdf/2106.03932) **[snippet]**

**Current models (all audio-visual)**
- **TalkNet:** 92.3% mAP on AVA (15.7M params, 1.5 GFLOPs) — [Light-ASD paper, Table 1](https://ar5iv.labs.arxiv.org/html/2303.04439)
- **Light-ASD (CVPR 2023):** 94.1% mAP on the AVA validation set.
  - Size: 1.0M params and 0.6 GFLOPs for three candidates, about 0.2 GFLOPs per face.
  - Inputs: 112×112 face crops and 13-dimensional MFCCs.
  - Speed: 4.49 ms for a single frame on an RTX 3090.
  - On the Columbia dataset it averages F1 81.1, against TalkNet 56.2 and LoCoNet 68.1.
  - Its advantage over earlier methods grows as faces shrink: +0.2, +1.4 and +3.2 mAP for large, medium and small faces.
  - Sources: [Light-ASD (ar5iv)](https://ar5iv.labs.arxiv.org/html/2303.04439); the released weights score 94.06% — [Light-ASD GitHub](https://github.com/Junhua-Liao/Light-ASD)
- **LoCoNet:** 95.2% mAP on AVA, 97.2% on Talkies and 68.4% on Ego4D. It beats prior methods by 3.4% when the active speaker's face is much smaller than other faces in the scene. The paper versions disagree on the exact gains — [LoCoNet arXiv v2](https://arxiv.org/html/2301.08237v2)
- **D²Stream (December 2025 preprint, not yet peer reviewed):** claims 95.6% mAP on AVA with about 80% less computation than GNN-based models — [D²Stream](https://arxiv.org/html/2512.19130v1)
- **UniTalk (2025):** AVA is mostly old movies. Models that are near-perfect on AVA "do not reach saturation" on UniTalk (crowded scenes, noisy backgrounds, under-represented languages), and the authors conclude that "ASD remains unsolved under realistic conditions" — [UniTalk abstract](https://arxiv.org/abs/2505.21954)

**Surveillance-style footage and body pose (most relevant to Roomlog)**
- The WASD benchmark has five categories: optimal conditions (OC), speech impairment (SI), face occlusion (FO), human voice noise (HVN) and surveillance settings (SS). SS is "the most challenging scenarios in WASD". Selected mAP scores:

  | Model | OC | SS | Overall |
  |---|---|---|---|
  | Light-ASD | 97.8 | 77.9 | 93.7 |
  | TalkNet | 95.8 | 77.5 | 92.3 |
  | FabuLight-ASD (upper body) | 97.7 | 77.3 | 94.3 |
  | TalkNet + body pose + audio | – | 81.5 (best SS) | not reported |

  Source: [FabuLight-ASD (arXiv)](https://arxiv.org/html/2411.13674v2)
- **FabuLight-ASD** adds a COCO-format 17-joint (or 11 upper-body) skeleton stream to Light-ASD's face and audio inputs. The joints come from HRNet/MMPose, which is the same keypoint format as Roomlog's YOLO11-pose. It adds 27.3% parameters (about 1.3M in total) and only 1.5–2.4% more MACs.
  - Body pose with audio and no face reaches 91.1 mAP (OC) and 75.0 mAP (SS) in a TalkNet adaptation.
  - On small faces (<64 px), Light-ASD falls to 81.7 mAP, against 93.0 for medium and 97.2 for large. Under voice noise with small faces it falls to 48.1, while pose lifts this to 60.5.
  - Source: [FabuLight-ASD](https://arxiv.org/html/2411.13674v2)
- **ConfLab** (overhead cameras at about 3.5 m, no faces visible) predicts speaking status from body pose alone (MS-G3D) at only AUC 0.676. A chest-worn accelerometer reaches AUC 0.80–0.81, and the two combined reach 0.823 — [ConfLab (ar5iv)](https://ar5iv.labs.arxiv.org/html/2205.05177)

**Lip-only visual voice activity detection (VVAD)**
- VVAD-LRS3 has about 44K samples, auto-labelled from LRS3. A CNN-LSTM baseline reaches about 92% test accuracy, and humans reach 87.93% on the same test set — [VVAD-LRS3 (ar5iv)](https://ar5iv.labs.arxiv.org/html/2109.13789)
- The same literature stresses that lip motion does not equal voice activity ("people move their lips from time to time although they are not speaking") — [VVAD-LRS3](https://ar5iv.labs.arxiv.org/html/2109.13789) **[snippet]**

**Practical face tooling**
- COCO-17 keypoints contain no mouth points, so mouth activity needs a separate face model.
- MediaPipe's short-range face detector works best for faces within 2 m of the camera, and its full-range model for faces within about 5 m — [MediaPipe face detection docs](https://mediapipe.readthedocs.io/en/latest/solutions/face_detection.html)
- MediaPipe Face Landmarker outputs 478 3-D face landmarks and 52 blendshape scores — [Google AI Edge, Face Landmarker](https://ai.google.dev/mediapipe/solutions/vision/face_landmarker)

**Headset and earbud calls**
- Public headset and earphone detection data is limited to small, mostly undocumented Roboflow Universe sets (CC BY 4.0, some with YOLOv8 checkpoints; one lists 320 images) — [Roboflow Headphones-detection](https://universe.roboflow.com/tatsi-shagova-pftso/headphones-detection); [Roboflow Earphone Detection](https://universe.roboflow.com/jugaad-hwthv/earphone-detection-fbkhf) **[snippet]**
- A non-camera signal exists. Microsoft Graph presence exposes activity values such as `InACall`, `InAConferenceCall` and `InAMeeting`, for Teams users only — [Graph presence resource](https://learn.microsoft.com/en-us/graph/api/resources/presence). Developers report mismatches, for example Graph returning Busy/InACall while the Teams client showed "In a meeting" — [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/316594/getting-correct-teams-in-a-meeting-presence-from-m)

### Inferences
- **Face size in Roomlog's setting** (own arithmetic: about 15 cm face width, 1920 px across the frame). With a 90° field of view, a face is about 144/d px wide at distance d metres: about 72 px at 2 m, 48 px at 3 m and 36 px at 4 m. With a 60° lens it is about 250/d px (about 62 px at 4 m). Room cameras therefore usually put faces in the "small" (<64 px) bucket, where every model degrades most and visual-only is weakest. A desk webcam at 0.5–1 m gives 150–300 px faces, in the "large" bucket.
- **A realistic camera-only design for Roomlog:**
  - Run a "mouth activity" score from face landmarks (for example the jaw-open blendshape, or lip distance over about 1–2 s windows) only when the face crop is at least about 64 px wide and roughly frontal. Otherwise report "unknown" rather than "not talking".
  - Combine it with YOLO-pose head and arm motion, as FabuLight-ASD does with COCO-17.
  - Smooth over seconds, and report "talking time" bands rather than per-frame states.
- **A "headset call" heuristic** combining several cues is plausible but unvalidated. The cues: seated at the computer (Roomlog already logs computer work), sustained mouth activity, no other tracked person in conversational range or orientation, and optionally a headset detection. An opt-in Teams/Graph presence feed would be far more reliable for "on a call" than any visual guess.
- Expect false positives from chewing, drinking, yawning and lip-moving while reading. Expect false negatives from face masks, side and back views and low light. Visual-only labels should be "likely talking", never "talking".

### Gaps
- I found no paper reporting a modern (2023–2026) visual-only ASD mAP on AVA, or any ASD accuracy on real office CCTV at 3–6 m. The WASD "surveillance settings" category is the closest proxy.
- I found no frame-rate ablation (for example 5 vs 15 vs 25 fps) for ASD. The AVA baselines used 20 fps face tracks; a minimum usable fps is not documented.
- Two further 2025 models are reported in search results only, so their URLs and venues are unverified: MuSED (95.6% mAP on AVA) and GateFusion (95.0%, WACV 2026).
- No published, validated detector for "talking on a headset or earbud call" from video was found.

---

## 2. Audio options: VAD, diarization, mic-array localisation, and "privacy-preserving audio"

### Takeaway
Audio settles "is someone talking" far more reliably and cheaply than video. Silero VAD is about 2 MB, runs in under 1 ms per 30 ms chunk on one CPU thread and is MIT-licensed. Diarization (who spoke when) is much harder at room distance: pyannote 3.1 has about 22% DER on AMI far-field and 50% on AVA-AVD. A microphone array plus camera can tie speech to a tracked person (as conference-room bars do). "Privacy-preserving audio" designs exist and are measurable, such as energy and zero-crossing features or audio low-passed to about 800–1250 Hz. Research shows they keep VAD working while making speech mostly unintelligible, but none is proven safe against stronger attacks.

### Cited Findings
**Voice activity detection**
- **Silero VAD:** JIT model "around two megabytes"; one audio chunk (30+ ms) takes "less than 1ms" on a single CPU thread; 8 kHz and 16 kHz input; trained on corpora covering over 6,000 languages; MIT licence (though one badge on the page says CC BY-NC 4.0, and the licence file is authoritative) — [Silero VAD GitHub](https://github.com/snakers4/silero-vad)
- A 2026 arXiv window-size study found that Silero VAD "consistently and significantly outperformed" WebRTC VAD — [Window Size Versus Accuracy in VADs (arXiv 2601.17270)](https://arxiv.org/html/2601.17270v1) **[snippet]**
- **[vendor claim]** Picovoice (which sells the Cobra VAD) reports true-positive rates at 5% false positives of 98.9% for Cobra, 87.7% for Silero and 50% for WebRTC, on an unnamed dataset — [Picovoice blog](https://picovoice.ai/blog/best-voice-activity-detection-vad/)
- In an end task, a diarization challenge system got 27.3% DER with WebRTC VAD and 26.8% with Silero — [DISPLACE 2023 system description](https://arxiv.org/pdf/2406.15516) **[snippet]**

**Speaker diarization (who spoke when)**
- pyannote/speaker-diarization-3.1 DER, with no forgiveness collar and overlap scored:

  | Dataset | DER (%) |
  |---|---|
  | AMI headset mix | 18.8 |
  | AMI far-field array (channel 1) | 22.4 |
  | AISHELL-4 | 12.2 |
  | AliMeeting | 24.4 |
  | DIHARD 3 | 21.7 |
  | VoxConverse | 11.3 |
  | AVA-AVD | 50.0 |

  The model is MIT-licensed and runs on CPU by default — [pyannote 3.1 model card](https://huggingface.co/pyannote/speaker-diarization-3.1)

**Microphone array plus camera**
- A real-time, causal edge ASD system combines a microphone array with a 360° camera. It uses detected head locations to query the audio instead of classic DOA estimation, handles up to 14 meeting participants, and costs 127 MFLOPs per participant — [arXiv 2309.08295](https://arxiv.org/abs/2309.08295)
- Fusing camera and mic-array cues improves multi-speaker DOA estimation — [arXiv 2105.06107](https://arxiv.org/pdf/2105.06107.pdf) **[snippet]**. A meeting system matching YOLO person angles to TDOA estimates targets at least 80% recall — [Sensors 2023, PMC10384276](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10384276/) **[snippet]**
- **[vendor claim]** Poly DirectorAI frames the active speaker or the whole group and composites up to six in-room people. It pairs a beamforming mic array with NoiseBlockAI, but HP/Poly do not document how audio and video are fused — [HP Poly DirectorAI](https://www.hp.com/us-en/poly/learning-hub/directorai.html)

**Privacy-preserving audio**
- Parthasarathi et al. (Idiap/EPFL, 2011) used four "privacy-sensitive" features: energy, zero-crossing rate, spectral flatness and kurtosis. Modelled with context, they detected speech/non-speech close to state-of-the-art spectral features, "without extracting and using any features that can be used to reconstruct the speech" — [Idiap RR / EPFL Infoscience](https://infoscience.epfl.ch/record/167421) **[snippet]**
- A 2023 paper warns that unintelligible output does not guarantee that no speech information can be extracted, and finds a prior adversarial method "practically ineffective" — [arXiv 2305.00011](https://arxiv.org/html/2305.00011v2) **[snippet]**
- A 2024 study of low-frequency audio "in the wild" tested sampling rates from 300 Hz to 20 kHz:
  - Whisper's word error rate exceeds 97.5% (VCTK) at 300–800 Hz and 98% (mingling audio) at 300–1250 Hz.
  - Humans recognised on average 0.75, 3.42 and 14.58 words per mingling clip at 800, 1250 and 2000 Hz.
  - The authors say "1250 Hz is a reasonable threshold that blocks most of the intelligible verbal content during mingling". Elsewhere they suggest 800 Hz for clean speech and 2000 Hz for mingling to keep VAD working, so the paper is internally inconsistent.
  - They conclude low-frequency audio is "not a comprehensive solution".
  - Source: [arXiv 2407.13266](https://arxiv.org/html/2407.13266v1)
- ConfLab's Midge badges recorded "privacy-preserving low-frequency audio" at 1250 Hz. That audio suffered "a significant amount of cocktail party noise and cross-contamination", so speaking status was annotated from video instead — [ConfLab (ar5iv)](https://ar5iv.labs.arxiv.org/html/2205.05177)
- **[vendor claim]** Humanyze says its badge microphones do not record conversations. It describes analysing interruptions, relative volume and tone instead — [Computerworld](https://www.computerworld.com/article/1635947/startup-humanyzes-people-analytics-wants-to-transform-your-workplace.html)

### Inferences
- **Lowest-risk audio design for Roomlog:**
  - On-device VAD on 16 kHz frames held only in RAM, never written to disk.
  - Output only per-second booleans or energy bands ("speech present in zone X").
  - No speaker embeddings: embeddings are voiceprints, which brings in BIPA (see Q5).
  - Associate speech with a tracked person only by spatial direction (mic array DOA matched to YOLO-pose head positions), never by voice identity.
- Better still, compute privacy-sensitive features (energy, zero-crossing rate, spectral flatness) or low-pass to at most about 1 kHz on the device before any model sees the audio. Say so plainly in documentation, because "we analyse but don't record" is exactly what Humanyze claimed and it did not prevent backlash.
- Diarization error rates of 20–50% at room distance mean per-person "talk time" from audio alone would be unreliable without close-talk microphones.

### Gaps
- No independent, head-to-head ROC-AUC of Silero vs WebRTC on one shared office dataset was found (Silero's own v5→v6 multi-domain ROC-AUC of 0.96→0.97 is reported only second-hand).
- No accuracy numbers were found for VAD fed only privacy-sensitive features or 800–1250 Hz audio in a real office.
- No published DOA error figures were found for meeting rooms; the snippets gave none.

---

## 3. Conversation and group detection, meeting detection and collaboration hotspots

### Takeaway
Free-standing conversation groups (F-formations) are detected from position plus head or body orientation, then clustered. On clean lab data (SALSA, Cocktail Party) F1 reaches about 0.7–0.83 at loose tolerance. In a realistic crowded setting (ConfLab, overhead cameras) classic methods only reach F1 0.40–0.56. Static "meeting detection" (N tracked people inside a room or desk-cluster zone for at least T minutes) is far easier and is what the space-analytics vendors actually sell. Roomlog's COCO-17 keypoints (nose, eyes, ears, shoulders, hips) already give head and body orientation, so a simple F-formation or "facing each other within about 1.5 m" detector is feasible. It should be presented as approximate.

### Cited Findings
- **SALSA:** the best graph-cut method reached only about F1 0.83, which the authors read as a sign that more sophisticated algorithms are needed — [SALSA paper](https://arxiv.org/pdf/1506.06882) **[snippet]**
- **ConfLab (2022):**
  - Setup: 48 participants; 14 GoPro cameras at 1080p and 60 fps; overhead cameras at about 3.5 m, chosen "to mitigate capture of faces".
  - Pose: person AP50 73.9 and keypoint AP50 45.3 from overhead views.
  - F-formation F1 at tolerance 2/3 (and at T=1): GTCG with head orientation 0.51 (0.40); GCFF with shoulder orientation 0.56 (0.36); GCFF with hip orientation 0.39 (0.25).
  - Some deep methods do not apply because they need the number of people to be known.
  - Source: [ConfLab (ar5iv)](https://ar5iv.labs.arxiv.org/html/2205.05177)
- **DANTE (CSCW 2020):**
  - Method: a learned pairwise "conversing" affinity, clustered with dominant sets.
  - Cocktail Party results (T=1 F1, averaged over five folds): +9% over GCFF, +13% over GComm and +44% over GTCG.
  - The dataset is about 30 minutes with 6 people — [DANTE (ar5iv)](https://ar5iv.labs.arxiv.org/html/1907.12910)
  - The repository's sample fold shows T=1 F1 ≈ 0.44 and T=2/3 F1 ≈ 0.73 — [DANTE GitHub](https://github.com/mswoff/DANTE) **[snippet]**
- **REFORM (Microsoft Research):** reports improved pairwise F-formation accuracy on SALSA over a state-of-the-art detector, but its metric is not comparable with F1 — [REFORM](https://arxiv.org/pdf/2008.07668) **[snippet]**
- **Speaking status inside groups:** from overhead pose it is weak (AUC 0.676), and better with a wearable accelerometer (about 0.80) — [ConfLab](https://ar5iv.labs.arxiv.org/html/2205.05177)
- **Badge-based collaboration measurement in practice:**
  - Bernstein & Turban (2018) used sociometric badges plus email and IM logs at two headquarters moving to open-plan offices. Face-to-face interaction fell about 70% while electronic interaction rose — [Phil. Trans. R. Soc. B, PMC6030579](https://pmc.ncbi.nlm.nih.gov/articles/PMC6030579)
  - One report gives average daily face-to-face time falling from about 5.8 h to about 1.7 h — [Japan Times](https://japantimes.co.jp/opinion/2018/07/07/commentary/world-commentary/open-plan-offices-making-us-less-social)
- Pentland's HBR piece: badges detected face-to-face interaction, conversation, movement and proximity, and "patterns of communication are the most important predictor of a team's success". The bank call-centre teams wore badges for six weeks — [HBR "The New Science of Building Great Teams" (copy)](https://professionals.childhood.org.au/app/uploads/2020/11/buildingteams_HBR.pdf) **[snippet]**
- **Meeting-room occupancy at scale:**
  - **[vendor claim]** VergeSense, analysing over 13,000 meeting rooms, reports 11.3% of meetings "ghosted" (booked but unused) and 27% of room use ad hoc (not booked) — [VergeSense press release](https://prnewswire.com/news-releases/vergesense-uncovers-insights-around-meeting-room-usage-amidst-global-trend-of-rising-office-utilization-301972172.html) **[snippet]**
  - **[vendor claim]** Butlr's thermal sensors claim about 95% headcount accuracy and no PII. Its meeting-room metrics include average headcount per meeting against room capacity, no-show rates, peak and average occupancy per zone, and dwell time — [Butlr meeting-room blog](https://www.butlr.com/blog/workplace-meeting-room-occupancy-sensor) **[snippet]**

### Inferences
- **A tiered approach suits Roomlog:**
  1. "Gathering": at least 2 tracked people inside a drawn zone (meeting room, desk cluster) for at least N minutes. This is robust and aggregate.
  2. "Conversation group": pairwise distance under about 1.2–1.5 m plus mutual head orientation from nose/eye/ear keypoints, clustered over time (a GCFF or DANTE-style affinity). Expect F1 around 0.4–0.6 in a cluttered office.
  3. "Active conversation": groups where mouth or VAD activity is present. Only with an opt-in microphone or close cameras.
- "Collaboration hotspots" should be zone-level heat maps of gatherings (time and place), not per-person interaction graphs. Who-talked-to-whom networks are what made Humanyze controversial (see Q4).

### Gaps
- No published F-formation accuracy was found specifically for seated office meetings or for desk-cluster chats from ceiling cameras.
- No numbers were verified for MatchNMingle F-formation detection; the search summaries were not traceable to a specific paper.
- No independent validation was found of the vendor accuracy claims for meeting-room counts (VergeSense 95% area sensors, 80–85% entryway; Butlr about 95%).

---

## 4. How workplace-analytics vendors use this, and what buyers find valuable vs creepy

### Takeaway
Commercial products that buyers accept measure rooms and groups, not people or speech. Examples are meeting-room occupancy, ghost meetings and right-sizing (VergeSense, Butlr), and calendar or email metadata aggregated above a minimum group size (Microsoft Viva). The products that drew backlash tied activity to named individuals (Microsoft Productivity Score, 2020) or used microphones on employees' bodies (Humanyze badges), even when the vendor said nothing was recorded. Talking or conversation detection lands on the "creepy" side unless it is anonymous, aggregated and opt-in.

### Cited Findings
**Accepted, aggregate products**
- **Microsoft Viva Insights:**
  - "Collaboration hours" = weekly time in meetings, email, Teams chats and Teams calls. It also reports after-hours collaboration, uninterrupted focus hours (blocks over 1 h with no meetings or messages), meeting hours and one-to-one time — [Viva Team insights](https://learn.microsoft.com/en-us/viva/insights/org-team-insights/team-insights) **[snippet]**
  - Managers see group insights only when the group meets the minimum group size. Microsoft's privacy page says the default is 5 and it cannot go lower — [Viva privacy considerations](https://learn.microsoft.com/en-us/viva/insights/privacy/privacy-considerations) **[snippet]**
  - A Tech Community post says the default is 10 and can be lowered to 5 — [Viva Insights blog](https://techcommunity.microsoft.com/blog/viva_insights_blog/whats-new-in-viva-insights/4164282) **[snippet]** (sources conflict)
- **[vendor claim]** VergeSense uses camera-based optical sensors that process images to counts on the device. Butlr uses thermal sensors marketed as camera-free and identity-free. Each vendor publishes comparison pages attacking the other — [VergeSense vs Butlr](https://www.vergesense.com/resources/compare/vergesense-vs-butlr); [Butlr vs VergeSense](https://butlr.com/blog/butlr-vs-vergesense) **[snippet]**

**Backlash: Microsoft Productivity Score (2020)**
- The October 2020 launch showed per-user activity (for example days sending email or using chat in a 28-day window).
- After "workplace surveillance" criticism, Microsoft announced on 1 December 2020 that user names would be removed and communication, meeting and collaboration measures would aggregate only at organisation level — [Microsoft 365 blog](https://www.microsoft.com/en-us/microsoft-365/blog/2020/12/01/our-commitment-to-privacy-in-microsoft-productivity-score/); [Engadget](https://www.engadget.com/microsoft-productivity-privacy-surveillance-criticism-203838425.html)

**Backlash: Humanyze sociometric badges**
- **What the badge senses:** a microphone, accelerometer and Bluetooth, used to measure movement, who people interact with and tone of voice.
- **Uptake [vendor claim]:** over 90% participation in every rollout, and staff who opt out could get a "placebo" badge — [Computerworld](https://www.computerworld.com/article/1635947/startup-humanyzes-people-analytics-wants-to-transform-your-workplace.html)
- **Claimed benefit:** in the Bank of America call-centre study, the result was to give teams breaks at the same time — [Irish Times](https://www.irishtimes.com/business/work/how-tracking-staff-boosts-revenue-and-why-we-should-worry-1.3305888) **[snippet]**
- **Main criticism:** that data would not stay anonymous and could feed hiring, firing and promotion decisions — [Harvard D3 RCTOM](https://d3.harvard.edu/platform-rctom/submission/wearables-at-work-is-the-rise-of-people-analytics-software-innovative-or-intrusive/index.html) **[snippet]**. Press framing included "would you let your boss track your mood?" — [ITPro](https://www.itpro.com/staffing/surveillance/27912/workplace-monitoring-would-you-let-your-boss-track-your-mood) **[snippet]**

### Inferences
- **What buyers value:**
  - Room right-sizing.
  - Ghost-meeting release.
  - Where ad-hoc collaboration actually happens (zones and time of day).
  - Whether people come in on anchor days and gather.
- **What reads as creepy:**
  - Anything that measures or ranks an individual's talking, conversations or "collaboration score".
  - Who-talks-to-whom graphs.
  - Any microphone near desks, even with "no recording".
- **For Roomlog:** report gathering and conversation counts per zone and per day, apply a minimum group size (Viva uses 5 or more), and keep talking detection off by default.

### Gaps
- I did not find a 2024–2026 survey quantifying employee acceptance of conversation or talk-time monitoring specifically, as opposed to monitoring in general.
- I found no documented organised employee revolt against Humanyze; the criticism came mostly from journalists and commentators.
- I could not fetch the VergeSense press release itself, so its date and method are unconfirmed.

---

## 5. Legal limits on audio and talking analysis at work (audio-specific)

### Takeaway
Audio is legally far riskier than video almost everywhere.
- **United States:** recording or eavesdropping on private in-person conversations without everyone's consent is a crime in all-party states (CA, FL, IL, MA, MD, MI, MT, NH, PA, WA, and others depending on the list). California's §632 also covers real-time eavesdropping with an "amplifying" device, not only recording.
- **New litigation:** cases target AI that "listens" without a human (CIPA's capability theory) and voiceprints (Illinois BIPA).
- **EU and UK:** regulators treat sound capture by workplace cameras as disproportionate (CNIL fines; the ICO says audio is "difficult to justify"; German authorities say "always switch audio off", with §201 StGB criminal risk).
- **EU AI Act:** bans inferring employees' emotions from voice, though raised voice or whispering as such is not covered.

Whether a device that outputs only "speech present" flags escapes these rules is untested; I found no case or regulator guidance either way.

### Cited Findings
**United States (federal and state)**
- Federal wiretap law defines "intercept" as "the aural or other acquisition of the contents of any wire, electronic, or oral communication through the use of any electronic, mechanical, or other device" — [EFF Internet Law Treatise, Wiretap Act](https://ilt.eff.org/Wiretap_Act.html) **[snippet]**
- "Contents" covers "any information concerning the substance, purport, or meaning" of the communication, and an "oral communication" requires an expectation that it is not subject to interception — [18 U.S.C. §2510, Cornell LII](https://www.law.cornell.edu/uscode/text/18/2510)
- California Penal Code §632 penalises anyone who, without the consent of all parties to a confidential communication, "uses an electronic amplifying or recording device to eavesdrop upon or record" it — [Cal. Penal Code §632](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PEN&sectionNum=632)
- **All-party consent for in-person conversations** ([RCFP Reporters Recording Guide](https://rcfp.org/reporters-recording-sections/in-person-conversations)):

  | State | Qualifier |
  |---|---|
  | California | "confidential communication" |
  | Florida | no consent needed where there is no "reasonable expectation of privacy" |
  | Illinois | "private oral conversation" that a participant "reasonably intended" to be private |
  | Massachusetts | applies only to secret recordings |
  | Michigan | private conversations; courts split on whether a participant may record |
  | Missouri | private in-person conversations (other sources classify Missouri as one-party, so this conflicts) |
  | Montana | hidden devices only |
  | New Hampshire | reasonable expectation of not being recorded |
  | Pennsylvania | expectation of not being "overheard or recorded" |
  | Washington | "private conversation"; consent can be given by a recorded announcement |
  | Maryland | private conversation |
  | Delaware | conflicting laws; follow the stricter one |

- The number of all-party states varies by source (about 11–12), and no official list exists — [Justia 50-state survey](https://justia.com/50-state-surveys/recording-phone-calls-and-conversations) **[snippet]**
- Venable (February 2026): multi-state employers face a patchwork, and some states are "hybrid" with different rules for in-person and phone conversations. The NLRA "does not confer a blanket right to record". It recommends giving "advance notice that meetings may be recorded" — [Venable](https://www.venable.com/insights/publications/2026/02/workplace-recordings-in-the-digital-age-balancing)
- Law-firm and compliance commentary says the audio side of security cameras is analysed separately from video. Disabling the microphone cuts legal risk, and in all-party states employers generally do not use camera audio — [Seyfarth](https://www.seyfarth.com/news-insights/workplace-recordings-and-eavesdropping-limiting-criminal-and-legal-liabilities.html); [J.J. Keller](https://jjkeller.com/learn/is-it-legal-to-record-conversations-in-the-workplace) **[snippet; I could not tell which of the two made which point]**

**United States: AI "listening" and voiceprint litigation**
- **Ambriz v. Google** (N.D. Cal., 10 February 2025): the court denied Google's motion to dismiss claims that Google Cloud Contact Center AI eavesdropped on customer-service calls under CIPA §631. It adopted the "capability test": a vendor that is capable of using the data for its own purposes can count as a third-party eavesdropper — [Goodwin](https://www.goodwinlaw.com/en/insights/publications/2025/02/alerts-practices-dpc-ftec-ai-voice-products-subject-to-california-invasion-of-privacy-claims) **[snippet]**
- Over a dozen copycat suits against AI call tools followed. Popa v. Microsoft (9th Cir., August 2025) may limit standing for claims without "private information" — [Maine Law SJIPL](https://sjipl.mainelaw.maine.edu/2025/12/18/the-collapse-of-capability-theory-ambriz-popa-and-the-future-of-article-iii-standing-in-ai-privacy-cases/) **[snippet]**
- **BIPA voiceprint suits:**
  - Gunderson v. Amazon (Alexa Voice ID): class of about 1.2 million certified in November 2025.
  - Otter.ai (August 2025) and Cruz v. Fireflies.AI (filed 18 December 2025): voiceprints of meeting participants.
  - Walmart (customer-call voice templates) and Carpenter v. McDonald's (drive-through voice AI).
  - All are allegations at the pleading or certification stage.
  - Sources: [Fisher Phillips](https://www.fisherphillips.com/en/insights/insights/ai-meeting-tools-are-the-latest-target-of-illinois-bipa-class-actions); [ABA Litigation](https://www.americanbar.org/groups/litigation/resources/newsletters/class-actions-derivative-suits/voiceprints-ai-bipa-new-trends-biometric-privacy-litigation/); [Epstein Becker Green](https://www.ebglaw.com/insights/publications/ai-meeting-assistants-and-biometric-privacy-lessons-from-the-fireflies-ai-lawsuit) **[snippet]**
  - A May 2026 wave of BIPA suits against Adobe, Amazon, Apple, Google, Meta, Microsoft, NVIDIA, ElevenLabs and Samsung concerns voice-model training — [Biometric Update](https://www.biometricupdate.com/202605/tech-giants-sued-under-bipa-over-voiceprints-used-to-train-ai) **[snippet]**

**EU, UK and Germany**
- **France (CNIL), French real-estate company (article dated 28 February 2025):** €40,000 fine for several breaches. To be proportionate, "the video surveillance device must not capture sound". Continuous sound and image recording of employees was "neither adequate, nor relevant, nor limited to what was necessary" (GDPR Art. 5(1)(c)) — [Legal500 / Arthur Cox](https://www.legal500.com/intelligence/ireland/privacy/employee-monitoring-at-work-regulatory-enforcement-actions-against-excessive-employee-monitoring-practices-continue)
- **France (CNIL), Samaritaine (2025):** €100,000 fine over concealed cameras able to record sound. Sound recording of employees was found excessive, a breach of minimisation — [CNIL](https://cnil.fr/en/hidden-cameras-cnil-sanctions-samaritaine) **[snippet]**
- **UK (ICO):** "Because recording conversations can be particularly intrusive, it's difficult to justify audio recording", and "it's unlikely the audio recording needs to be continuous" — [ICO, CCTV for your organisation](https://ico.org.uk/for-organisations/advice-for-small-organisations/cctv-and-dashcams/cctv-for-your-organisation-things-you-need-to-do/) **[snippet; the ICO's monitoring-workers page returned 403]**
- **Germany:** the Lower Saxony data protection authority says that if video equipment can record audio, the audio function "muss … stets deaktiviert werden" (must always be switched off). The legal bases for video surveillance "umfassen keine Tonaufnahmen" (do not cover audio recording). Secretly listening to the confidentially spoken word is a crime under §201 StGB — [iww.de](https://www.iww.de/pb/im-arbeitsverhaeltnis/videoueberwachung-videoueberwachung-duerfen-neben-bild-auch-audioaufnahmen-gemacht-werden-f160829)
- **EU AI Act Art. 5(1)(f):** prohibitions apply from 2 February 2025, with fines enforceable from 2 August 2025.
  - The Commission's guidelines list "using webcams and voice recognition systems to track employees' emotions, such as anger" (call-centre example) as prohibited.
  - Detecting that someone is smiling is not emotion recognition; concluding they are happy is.
  - Burnout or depression detection at work stays prohibited.
  - Source: [Lewis Silkin](https://www.lewissilkin.com/en/insights/2025/02/17/understanding-the-eu-ai-acts-prohibited-practices-key-workplace-and-advertising-102k011)
- **AI Act recital 18:** voice characteristics "such as a raised voice or whispering" are not covered unless used to infer emotions. Physical states such as fatigue are excluded. The Hungarian DPA ordered Budapest Bank to stop emotion analysis of call audio — [FPF](https://fpf.org/blog/red-lines-under-eu-ai-act-unpacking-the-prohibition-of-emotion-recognition-in-the-workplace-and-education-institutions/)

### Inferences
- A "speech present" flag computed in RAM, with no recording and no transcription, may fall outside "contents" under the federal Wiretap Act. California's "eavesdrop upon" wording, and the CIPA capability theory against AI vendors, mean a product that processes live workplace audio could still be sued in California. The product being local, with no vendor access, helps against the capability theory.
- Any speaker embedding or diarization that tells voices apart creates a likely BIPA "voiceprint" (Illinois). It should be avoided entirely, or opt-in with written consent.
- In the EU and UK, a microphone added to an always-on workplace camera system is the single most likely feature to make a deployment disproportionate. A visual-only "likely talking" signal stays inside the video DPIA.
- Under the AI Act, "talking yes/no", "voice level" and "number of people talking" stay outside Art. 5(1)(f). Anything labelled stress, frustration, conflict, engagement or tone crosses into prohibited emotion inference.

### Gaps
- No US case or EU/UK regulator decision was found on whether speech-presence or sound-level detection (no recording, no content) counts as interception, eavesdropping or "processing a conversation". This remains an open legal question.
- I could not fetch the ICO "monitoring workers" page (HTTP 403) or the full text of the Commission's final AI Act guidelines; the call-centre example is quoted from the draft via law-firm commentary.
- I did not verify the current all-party status of Michigan, Missouri, Oregon or Connecticut against the statutes; sources disagree.
