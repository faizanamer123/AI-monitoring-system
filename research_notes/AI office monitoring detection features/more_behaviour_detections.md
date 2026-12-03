# More person- and behaviour-level detections for an AI office camera (Roomlog): what each is good for, how to build it, how well it works, what it costs, how sensitive it is, and who already sells it

Research date: 2026-11-26. Scope: detection features beyond what Roomlog already has (sitting/standing/walking, sit-down/stand-up, enter/exit at marked doors, phone use, phone calls, computer work; YOLO11 pose COCO-17 + ByteTrack + a COCO object detector; local, anonymous, no video kept by default). Face recognition, phone sub-types and talking are out of scope (researched separately).

Source labels: **[vendor claim]** = the seller's own statement, not independently tested. **(via search summary)** = the number comes from a search-engine summary of the linked page; I did not open the primary page myself, so verify before quoting it publicly. Everything else was read on the linked page (PDF tables were extracted locally from the downloaded file). Companion notes in `research_notes/AI office monitoring feature roadmap/` (accuracy_benchmarks.md, video_analytics_platforms.md, legal_limits.md) already cover vendor platforms, counting accuracy and the general legal frame; this file reuses a few of their findings and says so.

Code check (this repository): Roomlog's object detector already keeps `("cell phone", "laptop", "keyboard", "tv", "mouse", "cup")` (`office/objects.py`), and `office/activity.py` derives on_call / using_phone / working from pose plus nearby objects, with distances measured in torso lengths. So "cup" is already detected but not used for any activity.

---

## Q1. Shared building blocks: which methods, models and datasets underpin these features, what compute do they need, and how far do benchmark numbers transfer to office cameras?

### Takeaway
Four method families cover almost the whole catalogue: (1) rules on pose keypoints plus dwell time (cheapest; what Roomlog already does), (2) object detectors, closed-set (COCO 80, Open Images 601 classes) or open-vocabulary (YOLO-World), (3) skeleton action recognisers (CTR-GCN, PoseC3D and others on NTU RGB+D), and (4) RGB video models (VideoMAE, TimeSformer, π-ViT) or VLMs. The main warning is transfer. Skeleton-only models that score 86–92% on lab-captured NTU RGB+D 120 drop to about 51–61% mean class accuracy on Toyota Smarthome, the closest public analogue of real, unscripted indoor cameras. RGB video models reach about 73% there. Atomic-action detection on AVA (movie footage) tops out around 32–38 mAP overall, and actions like "drink" and "fall down" sit far below that. Expect office-camera accuracy for fine-grained activities to be well below published benchmark headlines.

### Cited Findings

**Pose and object vocabularies already in the stack**
- COCO-pose has 17 keypoints (nose, eyes, ears, shoulders, elbows, wrists, hips, knees, ankles). There is no neck/C7, spine, hand-finger or foot point — [Ultralytics coco-pose.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco-pose.yaml)
- COCO's 80 detection classes include office-relevant `backpack`, `umbrella`, `handbag`, `tie`, `suitcase`, `bottle`, `cup`, `fork`, `knife`, `spoon`, `bowl`, `banana`, `apple`, `sandwich`, `pizza`, `donut`, `cake`, `chair`, `couch`, `potted plant`, `dining table`, `tv`, `laptop`, `mouse`, `keyboard`, `cell phone`, `microwave`, `sink`, `refrigerator`, `book`, `clock`, `scissors` — [Ultralytics coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml)
- Open Images V7 (601 classes) adds office classes COCO lacks: `Headphones`, `Whiteboard`, `Computer monitor`, `Desk`, `Coffee cup`, `Mug`, `Drink`, `Snack`, `Food`, `Printer`, `Waste container`, `Glasses`, `Tablet computer`, `Mobile phone`, `Pen`, `Bookcase`, `Kitchen appliance`. A `Cigarette` class does not appear in the class list. Ultralytics publishes YOLOv8 n/s/m/l/x checkpoints pretrained on Open Images V7 (`yolov8n-oiv7.pt`) — [Ultralytics open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml); [Ultralytics Open Images V7 docs](https://docs.ultralytics.com/datasets/detect/open-images-v7)
- Open-vocabulary detection: YOLO-World (CVPR 2024) reaches 35.4 zero-shot AP on LVIS at 52.0 FPS on one V100 (without TensorRT). Its "prompt-then-detect" design lets a fixed vocabulary be pre-encoded offline and re-parameterised into the weights — [YOLO-World, arXiv 2401.17270](https://arxiv.org/abs/2401.17270)

**Skeleton action datasets and the classes that matter for offices**
- NTU RGB+D 120: 114,480 samples captured with three Kinect V2 cameras. Office-relevant classes include A1 "drink water", A2 "eat meal/snack", A11 "reading", A12 "writing", A28 "make a phone call/answer phone", A29 "playing with phone/tablet", A30 "typing on a keyboard", A35 "nod head/bow", A41 "sneeze/cough", A42 "staggering", A43 "falling", A44–A47 "touch head (headache)", "touch chest", "touch back (backache)", "touch neck (neckache)", A48 "nausea or vomiting condition", A49 "use a fan … /feeling warm", A50–A52 punching/kicking/pushing another person, A61/A62 "put on/take off headphone", A103 "yawn", A104 "stretch oneself" — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)
- Toyota Smarthome: 31 activities, 16,115 videos, protocols cross-subject (CS) and two cross-view (CV1, CV2), scored as mean per-class accuracy (via search summary) — [UNIK, arXiv 2107.08580](https://arxiv.org/pdf/2107.08580.pdf). Its classes include Drink.Frombottle/Fromglass/Fromcan, Eat.Snack, ReadBook, UseTelephone, UseTablet, WatchTV, Takepills — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- ETRI-Activity3D: 112,620 samples, 55 daily-activity classes, 100 subjects (50 elderly, 50 adults), robot-viewpoint RGB-D — [ETRI-Activity3D, arXiv 2003.01920](https://arxiv.org/abs/2003.01920). Reported cross-subject accuracies: ESE-FN 93.5% (RGB, ResNeXt101), Shift-GCN 88.6% (skeleton) (via search summary) — [arXiv 2112.10992](https://arxiv.org/pdf/2112.10992)

**Benchmark numbers and the transfer gap (π-ViT, CVPR 2024, Tables 2–3, read from the paper)**
- NTU RGB+D 120 top-1 (CS / CSet): PoseC3D pose-only 86.0 / 89.6; InfoGCN 89.8 / 91.2; 3Mformer 92.0 / 93.8; PoseC3D RGB+pose 95.3 / 96.4; π-ViT (RGB at inference) 91.9 / 92.9; Video Swin 91.4 / 92.1 — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- Toyota Smarthome mean class accuracy (CS / CV1 / CV2): pose-only 2s-AGCN 60.9 / 21.6 / 32.3, PoseC3D 50.6 / 20.0 / 28.2, Hyperformer 57.5 / 31.6 / 35.2; RGB-only TimeSformer 68.4 / 50.0 / 60.6, Video Swin 69.8 / 36.6 / 48.6; π-ViT 72.9 / 55.2 / 64.8; π-ViT + 3D poses 73.1 / 55.6 / 65.0 — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- The π-ViT authors: PoseC3D "exhibits significantly lower accuracy in real-world scenarios, particularly in Smarthome environments. This suggests that PoseC3D's effectiveness is heavily dependent on the high quality of pose data". NTU "videos are predominantly captured in controlled laboratory settings" — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- The PYSKL toolbox (PoseC3D, ST-GCN++, CTR-GCN, MS-G3D, AAGCN, DG-STGCN; HRNet 2D skeletons for every dataset) reports 88.6% on NTU-120 X-Sub against a previous best of 88.9% (via search summary). The repository README says it "is currently not maintained by the developer" — [PYSKL, arXiv 2205.09443](https://arxiv.org/abs/2205.09443); [PYSKL GitHub](https://github.com/kennymckormick/pyskl)
- AVA v2.2 spatio-temporal action detection, overall mAP: SlowFast R101 29.0; VideoMAE ViT-B (K400) 31.8; STMixer ViT-B (K710+K400) 36.1; EVAD ViT-B (K710+K400) 37.7. Per-tube compute is in the trillions of FLOPs: 3.26–10.68 TFLOPs and 370–8,363 ms per 32–40-frame tube for the models compared — [Lee et al., "Classification Matters", ECCV 2024](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf)
- Per-class AVA AP across five recent detectors (via search summary of the same ECCV 2024 paper): "fall down" 11.8–23.4, "drink" 30.2–34.8, "lie/sleep" 51.4–60.4 — [ECCV 2024 paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf). The paper notes that "smoke" depends on "fine details (e.g., a cigarette)" — same source.

**Edge hardware reference point**
- NVIDIA Jetson Orin Nano Super developer kit: $249, 67 TOPS (up from 40 TOPS) (via search summary) — [NVIDIA blog](https://blogs.nvidia.com/blog/jetson-generative-ai-supercomputer); [Tom's Hardware](https://www.tomshardware.com/tech-industry/artificial-intelligence/nvidia-launches-new-usd249-ai-development-board-that-does-67-tops)
- A CPU-only fall-detection pipeline (background subtraction + BlazePose + random forest) ran at 29.7 FPS on a Ryzen 7 5800H laptop with no GPU — [Wang & Deng 2024, PMC10880526](https://pmc.ncbi.nlm.nih.gov/articles/PMC10880526/)

### Inferences
- Cost tiers for Roomlog, from cheapest to dearest: (a) a **new rule on existing pose + COCO outputs** adds no hardware (drinking = cup/bottle at the mouth, like the existing on_call rule; lying on the floor; standing-desk use; dwell and count rules); (b) a **second detector pass** (Open Images or YOLO-World for headphones, whiteboards, monitors, waste bins, coats) roughly doubles detector cost per sampled frame, but object-state features can run at 0.1–1 fps, not 30; (c) a **skeleton GCN** on the existing keypoints is light because it reads 17 points per frame, not pixels; (d) **RGB video transformers/action detectors** at trillions of FLOPs per tube need a GPU per few cameras and are only worth it where pose is known to fail (fine hand-object actions such as drinking vs eating vs smoking).
- The Smarthome result is the most decision-relevant number in this file. Ceiling or wall office cameras resemble Smarthome (oblique, partly occluded, unscripted) far more than NTU (frontal, close, staged). Skeleton-only recognition of fine activities like drinking, eating or reading should therefore be expected to land around 50–60% class accuracy before site tuning, not around 90%.
- Coarse whole-body states (lying vs upright, still vs moving, present vs absent, count in zone) are where pose rules stay reliable at a distance. Fine hand-object states need the object detector, and they degrade with distance and occlusion.

### Gaps
- No public benchmark uses ceiling-mounted open-plan office cameras for any of these activities. MEVA and MM-Office (which Roomlog already scores on) are the closest, and they cover only a few of the activity classes listed here.
- I did not find official PoseC3D/CTR-GCN FLOPs or Jetson FPS for skeleton recognisers, or YOLO11-pose FPS on the Orin Nano Super (the Ultralytics benchmark post shows the numbers only as charts).
- I did not get per-class Toyota Smarthome accuracies for drink/eat/read from a primary table. The π-ViT paper gives only per-class improvements.

---

## Q2. Ergonomics and wellbeing: posture quality (slouching, neck flexion, RULA/REBA), prolonged sitting, standing-desk use, screen distance, hydration/eating, stretching breaks

### Takeaway
Time-based wellbeing measures (sitting bouts without a break, standing-desk use, time upright) are cheap extensions of what Roomlog already logs, and there is occupational-health guidance behind them (build up to 2 hours a day of standing and light activity, then 4). Posture quality is much harder. Automated REBA from a single camera agreed with an expert only at kappa 0.25 in a 2025 study, with the neck and wrist the worst regions. COCO-17 has no neck or spine point, and desks hide the legs. Screen distance has no validated webcam method. Drinking and stretching can be done with pose plus object rules or skeleton classes (NTU has "drink water" and "stretch oneself"), but real-world accuracy for these is modest.

### Cited Findings

#### Posture quality, slouching and neck flexion (RULA/REBA from video)
- *Good for:* wellbeing and ergonomics programmes (musculoskeletal risk), usually as self-coaching or aggregate desk-setup audits.
- Automated REBA (TuMeke, proprietary single-camera AI) against an expert rater, Balogh et al., PLoS One 2025: linear-weighted kappa for the final REBA score 0.25 at self-selected video timepoints and 0.35 on still images; neck −0.27 (video) / 0.18 (stills); wrist 0.02 / −0.09; lower arm 0.06 / 0.23; trunk 0.24 / 0.63; legs 0.49 / 0.57. Humans also disagree: human inter-rater ICC for the final REBA score was 0.36; expert intra-rater ICC 0.89, novice 0.51. Small sample (21 clips, 3 workers, side/oblique views). The authors: "Further validation is needed to confirm the accuracy" — [Balogh et al. 2025, PMC12063896](https://pmc.ncbi.nlm.nih.gov/articles/PMC12063896)
- A 2D-pose RULA action-level classifier trained on lab lifting postures and Human3.6M reported about 93% accuracy at 29 fps (via search summary; year not shown) — [NSF PAR record](https://par.nsf.gov/servlets/purl/10184752)
- A MediaPipe BlazePose single-video system reportedly matched its lab reference in 84% of 132 trials, with lower agreement for RULA categories and distal upper-limb measures (via search summary; which of the returned papers reported this is uncertain) — [NZ Journal of Health, Safety & Practice](https://ojs.victoria.ac.nz/nzjhsp/article/download/11869/10483)
- Markerless and IMU systems compared against marker-based capture: RULA score medians showed "excellent" agreement (ICC > 0.75) for most manual-handling tasks (via search summary) — [University of Alberta thesis](https://era.library.ualberta.ca/items/0485a778-364c-4502-8c5b-40edda65a54e)
- Even sensor-based RULA disagrees with other RULA methods: weighted kappa 0.07–0.16 for arm and wrist and 0.21–0.28 for the final score (Xsens IMU vs another RULA approach, dentistry) (via search summary) — [PMC10136304](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10136304/)
- OpenPose joint-angle errors of 8.0° and 8.4° are cited from earlier studies (via search summary) — [DHM 2022 paper](https://pubs.lib.uiowa.edu/dhm/article/31780/galley/140225/view)
- A webcam/Raspberry Pi 5 MediaPipe sitting-posture prototype (side and diagonal views) detected forward lean 100% of the time, good posture 70% (the text says 70%, the table implies 75%), crossed legs 0% and leg-on-chair 50%. The desk hid the legs in the left-diagonal view, and slouching and hunched shoulders were claimed but not tested — [arXiv 2508.11683](https://arxiv.org/html/2508.11683v1)
- Forward-head posture is usually measured as the craniovertebral angle (C7 to tragus vs horizontal), and values below about 50–53° may indicate forward head posture. A MediaPipe + colour-marker tool reached r > 0.98 against manual Kinovea measurement (via search summary) — [MDPI Automation 6(4):88](https://www.mdpi.com/2673-4052/6/4/88)
- NTU RGB+D 120 includes "touch neck (neckache)" and "touch back (backache)" classes, which are gestures, not posture scores — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)
- *Vendors:* TuMeke sells AI video ergonomics (REBA/RULA) for industrial EHS — [PMC12063896](https://pmc.ncbi.nlm.nih.gov/articles/PMC12063896). I found no office-camera platform (Verkada, Hikvision, Avigilon, VergeSense) selling posture-quality scoring.

#### Prolonged sitting without breaks, and standing-desk use
- *Good for:* wellbeing (sedentary behaviour), justifying or auditing sit-stand desk spend.
- Expert statement (BJSM 2015, partly funded by Public Health England): for desk-based workers, build up to 2 h/day of standing and light activity during working hours, "progressing to a total accumulation of 4 h/day". Seated work "should be regularly broken up with standing-based work, the use of sit-stand desks, or the taking of short active standing breaks". The evidence is "largely observational and retrospective studies, or short-term interventional studies" — [Buckley et al. 2015, PubMed 26034192](https://pubmed.ncbi.nlm.nih.gov/26034192/); [BJSM full text](https://bjsm.bmj.com/content/49/21/1357.long)
- Desk-level posture states are reliable from pose where the torso is visible: forward lean was detected in all tested views in the prototype above, while leg states were not — [arXiv 2508.11683](https://arxiv.org/html/2508.11683v1)
- *Vendors:* no camera vendor found selling it. Occupancy sensors (VergeSense etc.) measure desk presence, not posture — [VergeSense passive occupancy post](https://www.vergesense.com/blog/signs-of-life)

#### Screen distance
- I found no peer-reviewed accuracy for webcam screen-to-eye distance. Hobby methods assume a fixed face width (14.3 cm, about 17 cm and 20 cm in different sources), and patents correct for sex, age, race and head turn, which shows how large the error from the assumption is (via search summary) — [Medium tutorial](https://medium.com/@aiphile/distance-estimation-with-single-camera-opencv-python-298a96383c2b); [US patent 12118736](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12118736)

#### Hydration/drinking and eating at desk
- NTU RGB+D 120 has "drink water" and "eat meal/snack" — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D). On Toyota Smarthome, adding pose guidance to a video transformer improved Drink.FromGlass by +33.3% and Eat.Snack by +13.7%. The most confused pairs included Drink.Frombottle vs Drink.Fromglass and Takepills vs UseTelephone — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- AVA "drink" AP is only about 30–35 for recent detectors (via search summary) — [ECCV 2024 paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf)
- COCO has `cup`, `bottle`, `bowl`, `sandwich`, `banana`, `apple`, `pizza`, `donut`, `cake`, `fork`, `spoon`; Open Images adds `Coffee cup`, `Mug`, `Drink`, `Snack` — [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml); [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml)

#### Stretching / exercise breaks
- NTU RGB+D 120 includes A104 "stretch oneself" — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D). No office vendor found selling stretch detection.

### Inferences
- **Prolonged sitting and standing-desk use** are the best wellbeing additions. They reuse existing sit/stand segments, need only per-track bout aggregation and a seat/desk zone, add no compute, and map to a published guideline (bouts, 2 h then 4 h/day upright). Main engineering risk: keeping one track ID across a long sitting bout (occlusion, lighting), which can split a bout. Use zone-based desk timelines ("desk 12 occupied seated 0–95 min") rather than person IDs, which also lowers sensitivity.
- **Posture quality from room cameras** is weak. COCO-17 has ears and shoulders but no C7 or spine points, so only crude proxies are possible (ear-ahead-of-shoulder offset in side view, shoulder-to-hip lean). Expert-vs-AI agreement is low even with a dedicated tool, and humans disagree with each other too. A defensible product is a coarse "leaning forward / upright / reclined" state from side-on views, or an opt-in personal webcam coach, not a RULA score from a ceiling camera.
- **Drinking** can be a rule twin of `on_call`: a `cup`/`bottle` box within about 0.5 torso lengths of the nose with a wrist raised. "Hydration tracking" overclaims, because cups are not identified as water and occlusion is common. Present it as "drink events" or "kitchen use", not hydration.
- **Screen distance** cannot be measured from room cameras with any validated accuracy. Skip it, or offer it only for the user's own webcam.

### Gaps
- No validation of ergonomic scoring from overhead or oblique office CCTV. All studies found use side or oblique handheld/tripod video of a single worker.
- No evidence that camera-triggered break nudges change sitting time (the 2015 statement predates camera coaching). I did not search intervention trials of prompt-based sit-stand nudging.
- The full Agostinelli et al. 2024 (Scientific Reports) validation of computer-vision RULA/REBA in real manufacturing could not be opened (HTTP 403).

---

## Q3. Fatigue and attention: drowsiness, eyes closed, head nodding, sleeping at desk, yawning — how feasible from office cameras, and where does the EU AI Act line sit?

### Takeaway
Eye-based drowsiness methods (eye aspect ratio, PERCLOS) come from driver monitoring, where a camera sits about a metre from a frontal face. On that kind of data, an EAR threshold reaches about 0.81 precision and 0.82 recall on the real-drowsiness UTA-RLDD set, and CNN detectors reach about 0.93–0.98. EAR is fragile to head pose, glasses and lighting, and nothing found validates it at room-camera distances. Coarse "head down on desk / slumped and still for N minutes" (sleeping at desk) is feasible from pose. Hikvision and ACTi sell it as "sleep on duty". Legally, fatigue is a physical state that Recital 18 excludes from "emotion recognition", so it is not banned by Art. 5(1)(f). But attentiveness, focus and boredom are argued to count as emotions/intentions, the Commission guidance says general stress monitoring at work is not allowed, and the safety exception covers only protection of life and health. So office-worker drowsiness scoring is legally exposed and reputationally toxic unless it is limited to genuinely safety-critical roles.

### Cited Findings

**Feasibility and accuracy**
- UTA-RLDD (real, not acted, drowsiness; webcam-style): EAR-based blink detection precision 0.812 / recall 0.82; YOLOv5s 0.920 / 0.904; YOLOv9c 0.934 / 0.978 (mAP@0.5 0.986, macro-F1 0.96); YOLOv11n 0.954 / 0.941. EAR's fixed threshold makes it "inherently sensitive to head-pose variations, partial occlusions (e.g., eyeglasses), and fluctuating illumination". The paper does not address distance or face resolution — [arXiv 2509.17498](https://arxiv.org/html/2509.17498v1)
- A webcam-only method combining PERCLOS with a heart-rate-variability signal from the face (imaging PPG) has been proposed to improve robustness — [Sensors 2022, PMC9323611](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9323611/)
- Yawning: the original YawDD labels whole videos as yawning. YawDD+ re-annotated about 124,201 frames and reported 99.34% classification accuracy and 95.69% detection mAP, with frame-level training improving frame accuracy by up to 6% (via search summary) — [YawDD+, arXiv 2512.11446](https://arxiv.org/html/2512.11446v1). NTU RGB+D 120 includes "yawn" (A103) and "nod head/bow" (A35) — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)
- AVA "lie/sleep" AP is about 51–60 for recent detectors, one of the easier AVA classes (via search summary) — [ECCV 2024 paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf)

**Vendors**
- Hikvision DeepinMind Behavior Analysis NVR, "Work Behavior Analysis": "Absence/ sleep on duty", "People overstay (loitering)", "Number of people" exception, "Using mobile phone". Each channel runs one analysis category (hard hat / work behaviour / street behaviour / perimeter) [vendor claim] — [Hikvision datasheet (DVS copy)](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf) (text extracted from the PDF)
- ACTi sleeping detection "continuously analyzes body posture, head position, and behavioral patterns from surveillance cameras" within configured zones. Listed uses include "office environments", "reception desks" and "overnight shift operations". No accuracy figures [vendor claim] — [ACTi sleeping detection](https://www.acti.com/applications/sleeping-detection). ACTi's absence detection checks for a missing person, not whether that person is the assigned employee (via search summary) — [ACTi absence detection](https://www.acti.com/technologies/absence-detection)
- A discontinued Dahua intelligent server detected a person "lying on the table" for longer than a threshold (via search summary) — [Dahua IVS-IP8000-2ZE-RM1](https://www.dahuasecurity.com/mena/products/All-Products/Discontinued-Products/IVS/IVS-IP8000-2ZE-RM1)

**EU AI Act line**
- Recital 18: emotion recognition does not cover physical states "such as pain or fatigue" (e.g. systems "used to detect the state of fatigue of professional pilots or drivers for the purpose of preventing accidents"), nor "the mere detection of readily apparent expressions, gestures or movements" unless used to infer emotions — [AI Act Recital 18](https://artificialintelligenceact.eu/recital/18/)
- Commission guidelines on prohibited practices (Feb 2025, non-binding), as summarised by law firms: a call centre "using webcams and voice recognition systems … to track their employee's emotions" is prohibited; physical states such as pain or fatigue are outside the ban — [CMS summary](https://cms.law/en/gbr/legal-updates/eu-commission-issues-guidelines-on-prohibited-ai-practices-part-ii)
- Wolters Kluwer analysis (31 Mar 2025): the guidelines indicate that "general monitoring of stress levels at the workplace is not permitted". The medical exception does not cover general stress, burnout or depression monitoring. The safety exception applies "only in relation to the protection of life and health and not to protect other interests" and still needs a proportionality test. The author's view: given the focus on cognitive states, "attentiveness, focus, and boredom are also relevant" (i.e. likely inside the emotion/intention concept) — [Wolters Kluwer Global Workplace Law & Policy](https://legalblogs.wolterskluwer.com/global-workplace-law-and-policy/the-prohibition-of-ai-emotion-recognition-technologies-in-the-workplace-under-the-ai-act/)
- Companion notes (legal_limits.md): Art. 5(1)(f) has applied since 2 Feb 2025, with fines up to €35m or 7% of turnover. Annex III 4(b) makes systems that "monitor and evaluate the performance and behaviour" of workers high-risk, from 2 Dec 2027 after the Digital Omnibus — [Annex III](https://artificialintelligenceact.eu/annex/3/); [AI Act Explorer, Digital Omnibus](https://artificialintelligenceact.eu/ai-act-explorer/digital-omnibus/)

### Inferences
- **Where the line sits, practically:** "eyes closed for 10 s", "head down on desk for 15 min" and "yawn count" describe a physical state or gesture, which Recital 18 excludes. "Drowsy", "inattentive", "disengaged", "bored" or a "focus score" infer a cognitive or emotional state, which falls under 5(1)(f) by the Wolters Kluwer reading. Using physical-state outputs to infer attention or engagement brings them back under the ban. Even when the label is allowed, per-worker sleep logs for an employer are Annex III 4(b) behaviour monitoring (high-risk) and need a GDPR necessity test.
- **Technical feasibility for Roomlog:** EAR/PERCLOS need reliable eye landmarks, meaning a large, roughly frontal face in the image (driver-monitoring geometry). Typical ceiling or corner office cameras will not provide that, and the face pipeline would make Roomlog process facial data it currently avoids. A pose-only "head below shoulders / slumped, still for > N min while seated" rule is feasible with existing keypoints, but it confuses sleeping with reading, praying, resting the eyes or looking at a phone on the lap.
- **Recommendation:** do not build drowsiness or attention for general offices. If buyers in safety-critical roles (security control rooms, night-shift operators of hazardous processes) ask, offer a "no-movement / unresponsive person" safety alert framed as a medical-emergency check (see Q4), not a sleep-on-duty discipline tool.

### Gaps
- No study found measures EAR/PERCLOS accuracy at office CCTV distances or resolutions.
- I did not open the Commission guidelines text itself. The attention/boredom reading is one law-blog author's interpretation, not the Commission's explicit wording.

---

## Q4. Safety: falls and medical emergencies (lying on floor), fire/smoke, fighting/aggression, running/panic, intruders after hours, tailgating, loitering, blocked fire exits, overcrowding vs capacity, evacuation headcounts

### Takeaway
Safety is where camera analytics have the clearest legitimate purpose and the most vendor precedent. "Person down / lying on the floor for N seconds" is the strongest candidate. Pose-based fall detectors score about 90% per frame in real time on CPU and 97–99% with heavier GCNs on staged datasets (UR Fall, Le2i). But staged-to-real transfer is poor: on OmniFall's in-the-wild falls, a VideoMAE model's fall sensitivity dropped to 0.15–0.21, and camera studies report high false-alarm rates on real footage. A "lying still on the floor" dwell rule is more robust than catching the fall motion itself. Blocked-exit, overcrowding, after-hours presence and loitering are count/zone/dwell rules that every major vendor ships. Fire/smoke video detection is only recognised by NFPA 72 when listed and performance-designed, so it can only be a supplement. Fighting detection reaches about 87–94% on RWF-2000 clips, but real-world use is questioned. Tailgating needs top-down cameras and badge-event integration.

### Cited Findings

#### Falls, person down, lying on floor
- Real-time CPU pipeline (background subtraction + BlazePose + cascaded random forest) on UR Fall + part of Le2i, per frame: accuracy 89.99%, sensitivity 90.33%, specificity 89.66%, F1 90.02%, 29.7 FPS on a laptop CPU; office-room scene accuracy 91.34%. Single person only; partial visibility (upper body only) was the main error source; no video-level or false-alarm-per-hour figures — [Wang & Deng 2024, PMC10880526](https://pmc.ncbi.nlm.nih.gov/articles/PMC10880526/)
- Heavier skeleton GCNs: three-stream ST-GCN 99.15% accuracy on UR Fall (via search summary) — [arXiv 2408.12211](https://arxiv.org/pdf/2408.12211); VIRA-GCN 99.81% on Le2i augmented with simulated rotations and occlusions, 4.06 M parameters (via search summary) — [Sensors 25(21):6783](https://www.mdpi.com/1424-8220/25/21/6783)
- OmniFall (2025) unifies eight staged datasets (CMDFall, UP Fall, Le2i, GMDCSA24, EDF, OCCU, MCFD, CAUCA; ~14 h, 101 subjects, 29 views) and adds OOPS-Fall, about 1.3k verified real accident segments. On OOPS-Fall, fall sensitivity was 0.68 (CS) / 0.82 (CV) for I3D, but only 0.21 / 0.15 for VideoMAE-K400 (specificity ~0.97), despite VideoMAE's better in-distribution balanced accuracy (0.78 CS). The authors report "significant performance gaps between in-distribution and in-the-wild scenarios" — [OmniFall, arXiv 2505.19889](https://arxiv.org/html/2505.19889v1)
- A camera fall algorithm tested on real-life footage dropped sharply, with an especially high false-alarm rate (via search summary) — [Debard et al. (KU Leuven)](https://homes.esat.kuleuven.be/~konijn/publications/2016/fallcam.pdf). Most camera datasets use staged falls by young actors, making false-alarm rates hard to estimate (via search summary) — [PMC4814805](https://pmc.ncbi.nlm.nih.gov/articles/PMC4814805)
- Wearable context: one commercial device's sensitivity fell from about 94% on simulated falls to 25% on real falls; a real-fall-trained accelerometer model ran at 0.56 false alarms/hour at > 80% sensitivity (via search summary) — [Sensors 2020, PMC7697900](https://pmc.ncbi.nlm.nih.gov/articles/PMC7697900)
- NTU RGB+D 120 has "falling" (A43), "staggering" (A42), "touch chest (stomachache/heart pain)" (A45), "nausea or vomiting condition" (A48) — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)
- *Vendors:* Verkada slip-and-fall — on-camera AI "analyzes multiple frames" to send near-real-time alerts; activity alerts cover falling, climbing and fighting (via search summary) [vendor claim] — [Verkada slip and fall](https://www.verkada.com/solutions/slip-and-fall/); [Verkada help: activity detection alerts](https://help.verkada.com/verkada-cameras/events-and-alerts/activity-detection-alerts). Hikvision NVR "Falling-down detection" [vendor claim] — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf). Dahua stereo-camera fall detection for nursing homes (via search summary) [vendor claim] — [Dahua fall detection](https://www.dahuasecurity.com/solutions/enterprise-solutions/healthcare/fall-detection). Ambient.ai "person falling" under Health and Safety (2022; via search summary) [vendor claim] — [Police1 / Ambient.ai release](https://www.police1.com/police-products/police-technology/emergency-response-software/press-releases/ambientai-unveils-new-weapon-and-early-warning-detection-capabilities-to-accelerate-response-and-prevent-high-severity-incidents-lgvw0CxfbZU99PTt). Hanwha AI packs include slip-and-fall (companion notes) — [Hanwha AIA-C01RET](https://hanwhavision.com/jp/products/software/analytics/A/aia-c01ret)

#### Fire and smoke
- D-Fire dataset: more than 21,000 images; 14,692 fire and 11,865 smoke boxes; 9,838 negative images with neither (including look-alikes) — [D-Fire GitHub](https://github.com/gaiasd/DFireDataset)
- Indoor-specific: HPO-YOLOv5 reported mAP@0.5 92.1% on its own 5,000-image indoor set (via search summary) — [PLOS ONE, PMC12040180](https://pmc.ncbi.nlm.nih.gov/articles/PMC12040180/)
- NFPA 72 recognises video image smoke detection (VISD) and flame detection (VIFD), but the systems, hardware and software included, must be listed for smoke detection and installed under a performance-based design. Typical use is large open or tall spaces (via search summary) — [Jensen Hughes](https://jensenhughes.com/insights/whats-the-deal-with-video-image-detection); [FIA Fact File 90](https://www.fia.uk.com/static/f3c3a6eb-d620-4904-89c8213a6906da63/FACT-FILE-90-Video-Fire-Detectors-and-Detection-Systems.pdf)

#### Fighting / aggression, running / panic, gathering
- RWF-2000: 2,000 surveillance clips; the original Flow Gated Network scored 87.25% test accuracy — [RWF-2000, arXiv 1911.05913](https://arxiv.org/abs/1911.05913)
- Skeleton + change detection (OpenPose): 90.25% on the RWF-2000 validation set with 60k trainable parameters — [GitHub: Violence-Detection-With-Human-Skeletons](https://github.com/atmguille/Violence-Detection-With-Human-Skeletons). CUE-Net (RGB transformer) 94.00% (via search summary) — [arXiv 2404.18952](https://arxiv.org/pdf/2404.18952)
- A survey judges real-world deployment of these methods "questionable", because real-world actions differ greatly from benchmark clips (via search summary) — [arXiv 2209.11680](https://arxiv.org/pdf/2209.11680)
- NTU RGB+D 120 includes punching/slapping, kicking and pushing another person (A50–A52) — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)
- *Vendors:* Hikvision "Street Behavior Analysis": people gathering (thresholds on number and duration; no alarm when people are apart), people running, violent motion, falling down [vendor claim] — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf). Dahua "violence detection" on stereo cameras (via search summary) — [Dahua fall detection page](https://www.dahuasecurity.com/solutions/enterprise-solutions/healthcare/fall-detection). Verkada fighting alerts (via search summary) — [Verkada help](https://help.verkada.com/verkada-cameras/events-and-alerts/activity-detection-alerts)

#### Intruder after hours and loitering
- Ambient.ai signatures include "loitering after hours" (Perimeter Control) and "loitering outside secure door" (Unauthorized Access), in a library of 150+ signatures (2022 releases and a 2025 blog; via search summary) [vendor claim] — [Police1 release](https://www.police1.com/police-products/police-technology/emergency-response-software/press-releases/ambientai-unveils-new-weapon-and-early-warning-detection-capabilities-to-accelerate-response-and-prevent-high-severity-incidents-lgvw0CxfbZU99PTt); [SecurityInfoWatch](https://www.securityinfowatch.com/gsx/article/21280273/ambientai-ambientai-unveils-weapon-and-early-warning-detection-capabilities); [Ambient.ai blog](https://ambient.ai/blog/ai-threat-signatures-security)
- Hikvision "People overstay (loitering)" alarm on overstay time [vendor claim] — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf). Axis Object Analytics "time in area" (companion notes) — [AOA user manual](https://help.axis.com/download/um_object_analytics_t10144039_2509.pdf)

#### Tailgating at access doors
- Genetec KiwiVision tailgating uses people counting on video alone; it is most accurate with top-down cameras, and "the more people overlap … the lower the accuracy" (via search summary) [vendor doc] — [Genetec TechDocs](https://techdocs.genetec.com/r/en-US/KiwiVisionTM-User-Guide-for-Security-Center-5.12.0.0/Tailgating-detection-scenario-for-KiwiVision-video-analytics)
- Avigilon via Camio claims a 93% reduction in false positives; Hakimo claims < 1% false positives (both via search summary) [vendor claims] — [Avigilon Camio integration](https://www.avigilon.com/integrations/camio); [Genetec partner hub: Hakimo](https://www.genetec.com/partners/partner-integration-hub/hakimo/alarm-monitoring). Ambient.ai lists "invalid badge reading followed by tailgating" (via search summary) and fuses video with access-control events (companion notes, Ambient data sheet) [vendor claim] — [Police1 release](https://www.police1.com/police-products/police-technology/emergency-response-software/press-releases/ambientai-unveils-new-weapon-and-early-warning-detection-capabilities-to-accelerate-response-and-prevent-high-severity-incidents-lgvw0CxfbZU99PTt)
- Academic entrance control: an overhead camera + floor sensors reached a BPCER of 7.1%; a camera-only blob/AdaBoost baseline had an EER of 5% with an identity claim and 11% without. The authors: camera methods "do not seem sufficient to guarantee reliable piggybacking detection" (via search summary) — [Springer chapter](https://unpaywall.org/10.1007%2F978-3-030-33904-3_74)
- An IPVM discussion of Axis tailgate analytics notes nuisance alarms when a door is held open for a colleague who has already badged in (via search summary) — [IPVM discussion](https://ipvm.com/discussions/15843)

#### Blocked fire exits
- Verkada "door blocked alerts periodically analyze camera thumbnails to detect obstructed doors" and recheck after a few minutes to rule out a propped or briefly blocked door. Available to all Command organisations on 30 Oct 2026; no accuracy figures [vendor claim] — [Verkada blog, Sept 2026](https://www.verkada.com/blog/new-camera-alerts-september-2026/). (A search summary gave 8 Oct 2026; the blog itself gives 8 Oct for wrong-way driving and 30 Oct for door blocked.)
- Hanwha's Retail & Business AI Pack includes blocked-exit detection (companion notes) [vendor claim] — [Hanwha AIA-C01RET](https://hanwhavision.com/jp/products/software/analytics/A/aia-c01ret)

#### Overcrowding vs capacity, evacuation headcounts
- Hikvision "Number of people" exception alarm counts people in a detection area against a threshold [vendor claim] — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf)
- Avigilon Alta Muster Report "uses the most recent access activity and occupancy counting technology" to build evacuation rosters (via search summary) [vendor claim] — [Day Wireless / Avigilon occupancy management](https://www.daywireless.com/avigilon/occupancy-management.htm). Camera vendors pitch assembly-point counting against the last known headcount per zone, with accuracy that "varies significantly" with placement (via search summary) — [Roboflow people counting](https://roboflow.com/ai/people-counting); [iFactory](https://ifactoryapp.com/ai-vision-camera/ai-vision-crowd-occupancy-monitoring-industrial-facilities)
- Companion notes: Verkada's own guidance says its occupancy trends are estimates, "not an exact people counter" — see video_analytics_platforms.md

### Inferences
- **Person down / lying on the floor** fits Roomlog best: no new model (pose already gives a horizontal torso low in the frame), a clear life-and-health purpose (inside the AI Act safety rationale and an easy GDPR balance), and the output is an alert, not a log about a person. Build it as "torso horizontal + hips near the floor plane + still for ≥ 30–60 s, outside sofa/bed zones", not as fall-motion classification, because staged-fall training transfers poorly (OmniFall). Report it as false alarms per camera-day and validate on staged office falls plus the OOPS-Fall subset.
- **Running/gathering/fighting** are rare in offices and have high false-alarm risk (a hurry to a meeting, a crowd at a cake). Low value for most office buyers. If shipped, use them only as thresholded alerts with no per-person history.
- **Blocked exits, over-capacity, after-hours presence and loitering** are zone, count and dwell rules on outputs Roomlog already has (person boxes, tracks, marked zones). Blocked exits need a stationary-object or background-change check on the exit zone (Verkada's thumbnail + recheck design is a good, cheap pattern). These add little compute and are low-sensitivity if they report counts and alerts, not identities.
- **Evacuation headcount** from cameras alone cannot give names. It can give "people still detected in zone X after the alarm", which is valuable and anonymous. Avigilon's roster approach needs access-control integration.
- **Fire/smoke**: offer at most a "possible smoke/flame seen, check" advisory. It must be marketed as not a fire detector (NFPA 72 listing and performance-based design are required for VISD/VIFD), and it needs its own detector trained on D-Fire plus indoor negatives (toasters, steam, sunlight).
- **Tailgating** needs a top-down camera at each controlled door and badge events to know how many people were authorised. That is outside Roomlog's anonymous-webcam scope unless an access-control integration is planned.

### Gaps
- No public dataset of real office falls or medical collapses. No vendor publishes false-alarm rates for fall, fighting, blocked-exit or loitering alerts.
- IPVM tests of vendor tailgating, loitering and crowd analytics are paywalled or unreachable from this environment.
- No camera-based evacuation-count accuracy figures from an independent source.

---

## Q5. Objects and space: unattended bags and left objects, desks claimed by belongings, whiteboard use, kitchen/printer/coffee queues, cleaning needs, meeting-room setups and no-shows, AV equipment and lights left on

### Takeaway
Space and object features are the best value-to-sensitivity trade in the catalogue, because many can be computed with no person attached at all. "Passive occupancy" (a desk claimed by a laptop, bag or coat while nobody sits there) is a product VergeSense already sells, and its own index puts passive time at about a third of desk and office use. Roomlog can approximate it with COCO classes it already detects (laptop, backpack, handbag, suitcase, cup) plus desk zones. Unattended-object detection scores 99%+ on the PETS 2006/ABODA benchmarks, but those are staged left-luggage scenes. In offices the useful version is "items left overnight / clean-desk" rather than a security alarm. Queue length and meeting-room no-shows are count/zone rules with clear facilities value (vendors cite 30–40% of booked rooms going unused). Whiteboard, printer, waste-bin and monitor classes exist in Open Images. Lights left on and AV left on have no published camera method, but are simple to derive.

### Cited Findings

#### Desk claimed by belongings ("desk squatting", passive occupancy)
- VergeSense describes passive occupancy as a space "claimed" by objects while nobody is there. Its vision sensors look for "leading indicators of passive occupancy": laptops, bags and clothing. Output is a per-desk Vacant/Occupied label; desks with belongings count as occupied; booked desks auto-release after 10 minutes only if no people or objects are detected (Jan 2021 post) [vendor claim] — [VergeSense: Passive Occupancy](https://www.vergesense.com/blog/signs-of-life)
- VergeSense's 4th Occupancy Intelligence Index (Jan–Jun 2024) put passive time at about a third of total time use of desks and offices (via search summary) [vendor data] — [VMBlog on the 4th edition](https://vmblog.com/bylines/vergesense-unveils-the-4th-edition-of-the-occupancy-intelligence-index/). The 8th edition covers Jan–Oct 2025 over 200M+ sq ft and 250,000 spaces with active and passive usage (via search summary) — [VergeSense 8th edition index](https://www.vergesense.com/resources/occupancy-intelligence-index/8th-edition-index)
- VergeSense claims about 95% area-level accuracy vs about 85% for Wi-Fi-derived counts (via search summary) [vendor claim] — [VergeSense guide to occupancy sensors 2025](https://www.vergesense.com/resources/blog/the-complete-guide-to-occupancy-sensors-for-your-workplace-in-2025)
- COCO already includes `laptop`, `backpack`, `handbag`, `suitcase`, `umbrella`, `cup`, `book`; clothing (coats, jackets) is not a COCO class — [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml)

#### Unattended bags / left objects
- 2024 IEEE Access two-stage method (sequential candidate filter + YOLOv8l): 99.20% accuracy on combined PETS 2006 + ABODA and 99.70% on ABODA; the accuracy definition was not visible (via search summary) — [IEEE Access 2024 (DOAJ)](https://doaj.org/article/c7cacf81070444129dc1f94196e27bd2)
- ABODA: 11 sequences covering crowds, lighting changes, night, indoor and outdoor (via search summary) — [ZBS, arXiv 2303.14679](https://arxiv.org/pdf/2303.14679). PETS 2006: seven left-luggage scenarios of rising complexity — [EPFL record](https://infoscience.epfl.ch/record/146491)
- *Vendors:* Hanwha, Axis and others ship "time in area" and object-left logic (companion notes); Ambient.ai and Verkada focus on people-centred security events — see video_analytics_platforms.md

#### Queues at kitchen, printer, coffee machine
- Verkada Queue Trends (Oct 2025) reports how many people or vehicles wait and for how long [vendor claim] — [Verkada Oct 2025 updates](https://www.verkada.com/updates/october-2025-product-updates/). Hanwha AI pack: queue events with count thresholds [vendor claim] — [Hanwha AIA-C01RET](https://hanwhavision.com/jp/products/software/analytics/A/aia-c01ret)
- Open Images classes for the targets: `Printer`, `Coffee cup`, `Kitchen appliance`, `Mug` — [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml)

#### Meeting rooms: no-shows ("ghost meetings"), setup, whiteboard, AV
- Industry figures put unused booked rooms at 30–40% (over 50% without check-in); VergeSense cites ghosted meetings as 37% of meetings worldwide; Worklytics uses a 34% enterprise baseline. These are vendor estimates, not audited studies (via search summary) — [VergeSense: how many meetings are ghosted](https://www.vergesense.com/resources/blog/how-many-scheduled-meetings-are-ghosted); [Worklytics](https://www.worklytics.co/resources/killing-ghost-meetings-data-driven-tactics-saved-enterprise-300k-year); [Density: ghost meetings](https://www.density.io/blog/ghost-meetings)
- Open Images has `Whiteboard`, `Computer monitor`, `Television`, `Desk`, `Chair`; COCO has `tv`, `chair`, `dining table` — [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml); [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml)

#### Cleaning needs and mess
- Open Images has `Waste container`; COCO has `cup`, `bottle`, `bowl` and food classes that can serve as "leftover items" proxies — [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml); [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml)

### Inferences
- **Passive occupancy / desk claimed** is the top space feature. It needs desk zones (Roomlog already has zone marking), per-zone presence of `laptop`/`backpack`/`handbag`/`suitcase`/`cup`/`book` with no person for > N minutes, and an optional second detector pass for coats (Open Images has no reliable "coat on chair" class; a fine-tuned class or open-vocabulary prompt "jacket on chair" would be needed). It is anonymous by construction and has a direct buyer (hot-desk policy, desk-booking auto-release).
- **Meeting-room ghost/no-show and right-sizing** (people count vs room capacity vs booking) is high-value space data. It needs calendar integration for "booked", and otherwise uses counts Roomlog already produces. "Standing meetings" and "whiteboard used" (a person standing within reach of a whiteboard zone for > N s) are cheap extras for workplace-design questions.
- **Unattended items**: in offices, reframe it as "items left after hours" (clean-desk, security sweep) using a nightly snapshot diff per desk zone. The 99% benchmark numbers come from staged left-luggage scenes and should not be quoted as office accuracy.
- **Lights left on / screens on in empty rooms** (energy): mean frame brightness per zone and a `tv`/monitor "screen lit" check, combined with zero people for > N min. Trivial compute, no person data, a clear energy case. I found no vendor or paper for this, so the method is my inference.
- **Queues**: count of people in a queue zone plus dwell time. Low difficulty and low sensitivity, but only valuable where a real bottleneck exists (canteens, a single coffee machine, reception).

### Gaps
- No independent accuracy figures for passive-occupancy detection. VergeSense's are vendor claims.
- No published method or vendor product found for camera-based "lights left on", "mess/cleaning needed" or "AV left on". These rest on inference.
- Coat/jacket-on-chair detection accuracy is unknown; I found no dataset for it.

---

## Q6. Other activities: eating, drinking, smoking/vaping indoors, headphones worn, reading/writing on paper, laptop vs desktop, standing meetings, hand raising

### Takeaway
These split into (a) object-presence states that a detector plus pose geometry can do (laptop vs desktop, headphones on head, book/paper in hands, cup at the mouth), and (b) fine hand-object actions where skeleton-only accuracy is weak (eating vs drinking vs taking pills, reading vs writing). Smoking detection exists (fire-exit CCTV: mAP@50 83.7%, recall 78.9%), but cigarettes are tiny and vape aerosol is fleeting, and indoor smoking is rare in offices that already ban it. Hand raising is a classroom feature (pose+LSTM F1 0.76) with little office use.

### Cited Findings

#### Eating and drinking
- NTU classes "drink water" and "eat meal/snack"; Toyota Smarthome Drink.* and Eat.Snack classes, with frequent confusions between drink types and with Takepills/UseTelephone — [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D); [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- AVA "drink" AP about 30–35 for recent detectors (via search summary) — [ECCV 2024 paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf)

#### Smoking and vaping indoors
- CCTV smoking detection in fire-exit zones (benchmarking YOLOv8/11/12 and a custom YOLOv8 variant): recall 78.90% and mAP@50 83.70% (via search summary) — [arXiv 2508.11696](https://arxiv.org/abs/2508.11696)
- YOLOv8-MNC adds a small-target layer for cigarettes and reports +5.7% mAP over YOLOv8 on its own dataset — [PMC10483128](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10483128/)
- Public vape/cigarette datasets are small, community-made Roboflow sets (e.g., 1,149 images, CC BY 4.0) with no published metrics (via search summary) — [Roboflow vape-cigarette-detection-2](https://universe.roboflow.com/stelar/vape-cigarette-detection-2)
- Open Images V7 has no `Cigarette` class (checked in the class list) — [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml). AVA's "smoke" class depends on seeing "a cigarette" as a fine detail — [ECCV 2024 paper](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03079.pdf)
- *Vendors:* a Dahua thermal camera is sold with deep-learning smoking and calling detection triggering voice and light warnings (distributor page) [vendor claim] — [ic.plus DH-TPC-BF1241P](https://www.ic.plus/products/d-tpc-bf1241p-d7f8.html). Dahua WizMind X lists "smoking" and "calling" as motor-vehicle driver attributes (companion notes) — [Dahua IPC-HDBW71242E1-Z-X](https://dahuasecurity.com/products/All-Products/Network-Cameras/WizMind-X-Series/12MP/IPC-HDBW71242E1-Z-X)

#### Headphones / earbuds worn
- Open Images V7 has a `Headphones` class; NTU has "put on headphone" / "take off headphone" (A61/A62) — [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml); [NTU RGB+D GitHub](https://github.com/shahroudy/NTURGB-D)

#### Reading paper, writing
- NTU "reading" (A11) and "writing" (A12). Pose guidance improved the Reading/Writing pair by +23.5% on NTU120 and WatchTV/ReadBook by +40.6% on Smarthome, which shows these are confused by baseline video models — [π-ViT, arXiv 2311.18840](https://arxiv.org/abs/2311.18840)
- COCO `book`; Open Images `Book`, `Pen` — [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml); [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml)

#### Laptop vs desktop
- COCO separates `laptop` from `tv` (monitor), `keyboard` and `mouse`; Open Images adds `Computer monitor` and `Tablet computer` — [coco.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/coco.yaml); [open-images-v7.yaml](https://github.com/ultralytics/ultralytics/blob/main/ultralytics/cfg/datasets/open-images-v7.yaml). Roomlog's `working` rule already treats laptop, keyboard, tv and mouse alike (`office/activity.py`).

#### Hand raising
- Pose + LSTM on 36 real classroom videos (127 students, grades 5–12, 2,442 annotated hand-raising events): F1 0.76 (via search summary) — [arXiv 2310.02522](https://arxiv.org/pdf/2310.02522v1.pdf) / [TUM mediaTUM record](https://mediatum.ub.tum.de/node?id=1714242) (attribution between these two results is uncertain)
- SCB-dataset: YOLOv7 up to 85.3% mAP for hand-raising; v1 had 4,003 images and 11,248 labels (via search summary) — [SCB-dataset, arXiv 2304.02488](https://arxiv.org/abs/2304.02488)

#### Standing meetings
- No dataset or vendor found. It can be composed from Roomlog's existing outputs: two or more people standing within a meeting zone for > N minutes.

### Inferences
- **Laptop vs desktop** is a one-line split of the existing `working` rule (laptop vs tv/monitor+keyboard), useful for hot-desk equipment planning (where to put docks and monitors). Very low cost and low sensitivity if reported per desk zone.
- **Drinking/eating at desk**: the drinking rule is cheap (cup/bottle near the mouth). Eating is harder (small food items, cutlery partly covered by COCO). Value is modest: clean-desk policy, kitchen-vs-desk eating for amenity planning. Per-person eating logs feel intrusive and touch health-adjacent data. Report aggregates per zone, not per person.
- **Headphones worn** is detectable with an Open Images pass at desk distances (over-ear more than earbuds). Its likely use ("focus mode" signals) drifts towards attention inference, so it is low value with medium sensitivity.
- **Smoking/vaping** needs a dedicated small-object model, fine-tuning on site footage and probably smoke/vapour cues. Offices already have smoke detectors and no-smoking rules. Low priority, with disciplinary overtones.
- **Hand raising** has no clear office use (hybrid meetings use software buttons). Skip.

### Gaps
- No office-camera accuracy numbers for any of these activities. No public dataset of headphones-worn at CCTV distances or of vaping indoors with metrics.

---

## Q7. Privacy and legal sensitivity across the catalogue: which detections carry the most risk, and why?

### Takeaway
Sensitivity depends less on the model than on three choices: whether the output is tied to a person track (vs a zone or a count), who sees it (the person, facilities, or a line manager), and whether the label describes a physical state or infers a mental one. Skeleton data is not anonymous in a strict sense, because gait and pose sequences can re-identify people about 80% of the time in research settings. So per-person behaviour logs (sleep, posture, eating, smoking) are personal and arguably biometric data under the AI Act definition, and they push Roomlog into Annex III 4(b) high-risk territory. Zone-level, person-free outputs (desk claimed, room count vs capacity, blocked exit, lights on, queue length) are the low-risk core.

### Cited Findings
- Skeleton trajectories leak identity: a re-identification classifier reached about 80% accuracy on average across ShiftGCN, MS-G3D and 2s-AGCN (via search summary) — [AAAI paper](https://ojs.aaai.org/index.php/AAAI/article/view/26754/26526). Pose-preserving anonymisation "leaves gait identity largely intact" (via search summary) — [Sensors 26(1):187](https://www.mdpi.com/1424-8220/26/1/187). Skeleton anonymisation methods exist but are early research — [arXiv 2405.05428](https://arxiv.org/pdf/2405.05428)
- AI Act Art. 3(34) defines biometric data to include "behavioural characteristics" without the GDPR's unique-identification condition; Art. 3(39) defines emotion recognition as inferring "emotions or intentions" from biometric data (companion notes) — [AI Act Art. 3](https://artificialintelligenceact.eu/article/3/)
- Recital 18 excludes physical states (pain, fatigue) and "readily apparent" gestures and movements unless used to infer emotions — [Recital 18](https://artificialintelligenceact.eu/recital/18/)
- The safety exception in Art. 5(1)(f) covers only "protection of life and health", and general workplace stress monitoring is not permitted — [Wolters Kluwer](https://legalblogs.wolterskluwer.com/global-workplace-law-and-policy/the-prohibition-of-ai-emotion-recognition-technologies-in-the-workplace-under-the-ai-act/)
- Annex III 4(b): systems to "monitor and evaluate the performance and behaviour of persons" in work relationships are high-risk — [Annex III](https://artificialintelligenceact.eu/annex/3/)
- Vendor precedent for the most surveillance-flavoured features: Hikvision ships "absence/sleep on duty" and "using mobile phone" as work-behaviour alarms [vendor claim] — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf); ACTi markets sleeping detection for offices and reception desks [vendor claim] — [ACTi](https://www.acti.com/applications/sleeping-detection)

### Inferences
Sensitivity tiers (my synthesis, for the ranking in Q8):
- **Low** (no person attached; facilities data): desk claimed by belongings, room count vs capacity, ghost meetings, queue length, blocked exit, lights/screens on in empty rooms, items left after hours, whiteboard used, laptop vs desktop per desk zone.
- **Low–medium** (person-level but alert-only, with a life-and-health purpose): person down / lying on the floor, evacuation "still inside" counts, fire/smoke advisory.
- **Medium** (per-person behaviour, but physical and potentially self-serving to the worker): sitting bouts and break reminders, standing-desk use, drinking events, stretching. Becomes low if delivered only to the person or aggregated by zone/team with a minimum group size.
- **High** (security alerts that profile people, or health-adjacent per-person scores): after-hours presence of named staff, loitering, fighting/running alarms, posture-risk scores per worker (health data under GDPR Art. 9 is arguable), eating logs, smoking/vaping detection (disciplinary), headphones worn.
- **Very high / avoid in general offices**: drowsiness, eyes closed, yawning, sleep-on-duty, any "attention" or "focus" metric. The physical-state label is technically allowed, but it is employer-facing behaviour monitoring of the worst reputational kind, it slides easily into prohibited attention/emotion inference, and it needs facial data Roomlog does not process today.

### Gaps
- No regulator guidance found that addresses pose-only (no face) behaviour logging specifically. Whether COCO-17 keypoints are "biometric data" under AI Act Art. 3(34) is not settled.

---

## Q8. Which additions are most valuable relative to difficulty and sensitivity? (ranking)

### Takeaway
The best next features are the ones that reuse Roomlog's existing pose, tracker, COCO detector and zones, serve facilities or safety buyers, and can be reported without attaching them to a person: (1) desk claimed by belongings, (2) room/zone count vs capacity with ghost-meeting and right-sizing reports, (3) person down / lying on the floor, (4) sitting-bout and standing-desk metrics reported per desk zone or to the individual, (5) blocked exit and after-hours "still inside" sweeps. The weakest bets are drowsiness/attention (legally exposed, technically infeasible at office distances), RULA from ceiling cameras (low agreement), screen distance (no validated method), tailgating (needs top-down cameras and badge integration), and smoking/vaping (small objects, low office value).

### Cited Findings
- Vendors already sell the facilities and safety features in this ranking: passive occupancy (VergeSense) — [VergeSense](https://www.vergesense.com/blog/signs-of-life); slip-and-fall, fighting, blocked doors and queue trends (Verkada) — [Verkada slip and fall](https://www.verkada.com/solutions/slip-and-fall/), [Verkada Sept 2026 blog](https://www.verkada.com/blog/new-camera-alerts-september-2026/), [Verkada Oct 2025 updates](https://www.verkada.com/updates/october-2025-product-updates/); gathering/running/violent motion/falling and sleep-on-duty (Hikvision) — [Hikvision datasheet](https://specsheets.dvs.co.uk/iDS-9632NXI-I8BA.pdf); tailgating and loitering after hours (Ambient.ai) — [Police1 release](https://www.police1.com/police-products/police-technology/emergency-response-software/press-releases/ambientai-unveils-new-weapon-and-early-warning-detection-capabilities-to-accelerate-response-and-prevent-high-severity-incidents-lgvw0CxfbZU99PTt); blocked exit, queue and slip-and-fall (Hanwha) — [Hanwha AIA-C01RET](https://hanwhavision.com/jp/products/software/analytics/A/aia-c01ret)
- Transfer and accuracy evidence behind the difficulty scores: skeleton-only Smarthome accuracy 50.6–60.9% vs 86–92% on NTU — [π-ViT](https://arxiv.org/abs/2311.18840); staged-to-wild fall gap — [OmniFall](https://arxiv.org/html/2505.19889v1); REBA AI-vs-expert kappa 0.25 — [PMC12063896](https://pmc.ncbi.nlm.nih.gov/articles/PMC12063896); EAR fragility — [arXiv 2509.17498](https://arxiv.org/html/2509.17498v1); camera-only tailgating judged insufficient — [Springer chapter](https://unpaywall.org/10.1007%2F978-3-030-33904-3_74)
- Buyer demand signals: passive time about a third of desk/office use (vendor data, via search summary) — [VMBlog](https://vmblog.com/bylines/vergesense-unveils-the-4th-edition-of-the-occupancy-intelligence-index/); 30–40% of booked rooms unused (vendor estimates, via search summary) — [VergeSense](https://www.vergesense.com/resources/blog/how-many-scheduled-meetings-are-ghosted); sedentary guideline 2 h → 4 h/day upright — [Buckley et al. 2015](https://pubmed.ncbi.nlm.nih.gov/26034192/)

### Inferences

Scoring (my judgement from the findings above). Value = buyer value (W wellbeing, S safety, P space planning, O operations). Difficulty = effort and accuracy risk for Roomlog's stack (1 easy to 5 hard). Sensitivity = privacy and legal exposure as typically delivered (1 low to 5 very high). Extra compute: "none" = rules on existing outputs; "+det" = a second detector pass at low fps; "+GCN" = a skeleton classifier; "+video" = an RGB video model on a GPU.

| Rank | Feature | Value | Difficulty | Sensitivity | Extra compute | Vendors selling it | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Desk claimed by belongings (passive occupancy) | P: high | 2 | 1 | none (+det for coats) | VergeSense | Uses COCO laptop/backpack/handbag/suitcase/cup + desk zones; anonymous by design |
| 2 | Room/zone count vs capacity; ghost meetings; room right-sizing | P/O: high | 1–2 | 1 | none | Verkada, Hikvision, Density, VergeSense | Needs calendar link for "booked" |
| 3 | Person down / lying on floor ≥ N s | S: high (rare, severe) | 3 | 2 | none (+GCN optional) | Verkada, Hikvision, Dahua, Hanwha, Ambient | Dwell rule beats fall-motion classifiers in the wild; measure false alarms per camera-day |
| 4 | Sitting bouts, break reminders, standing-desk use | W: medium–high | 2 | 3 (1 if self-only or aggregated) | none | none found (camera) | Guideline-backed; per-desk-zone timelines avoid ID drift |
| 5 | Blocked fire exit / obstructed door | S/compliance: medium–high | 2 | 1 | none (background diff) | Verkada (Oct 2026), Hanwha | Copy the thumbnail + recheck design |
| 6 | After-hours "still inside" sweep; evacuation zone counts | S: medium | 2 | 2–3 | none | Avigilon Alta (with badges), Ambient | Anonymous counts only; names need access control |
| 7 | Laptop vs desktop per desk; equipment use | P: medium | 1 | 1 | none | none found | Split of the existing `working` rule |
| 8 | Items left after hours / clean desk | O/S: medium | 2–3 | 1 | none | Axis/Hanwha (time in area) | Nightly snapshot diff per desk; do not quote PETS/ABODA 99% |
| 9 | Lights / screens left on in empty rooms | O (energy): medium | 1–2 | 1 | none | none found | Brightness + zero people; inference only, unvalidated |
| 10 | Queue length at kitchen/printer/coffee | O: low–medium | 1–2 | 1 | none | Verkada, Hanwha | Only where a real bottleneck exists |
| 11 | Whiteboard use, standing meetings, meeting-room setup | P: low–medium | 2–3 | 1–2 | +det | none found | Open Images has Whiteboard |
| 12 | Drinking events (cup/bottle at mouth) | W: low–medium | 2–3 | 3 | none | none found | Twin of the on_call rule; do not call it "hydration" |
| 13 | Loitering at doors, running, gathering | S: low–medium in offices | 2–3 | 3–4 | none | Hikvision, Ambient, Axis | Nuisance alarms likely in busy offices |
| 14 | Fire/smoke advisory | S: low (supplement only) | 3 | 1 | +det | VISD vendors (listed systems) | Not an NFPA 72 detector unless listed and performance-designed |
| 15 | Stretching / exercise breaks | W: low–medium | 3 | 3 | +GCN | none found | NTU "stretch oneself" class exists; real accuracy unknown |
| 16 | Eating at desk | W/O: low | 3–4 | 3–4 | +det/+video | none found | Fine hand-object action, weak skeleton-only accuracy |
| 17 | Fighting / aggression | S: low–medium in offices | 4 | 3–4 | +GCN/+video | Verkada, Hikvision, Dahua | RWF-2000 87–94% clip accuracy; real-world use questioned |
| 18 | Posture quality (slouch/neck, RULA/REBA) | W: medium | 4–5 | 4 | none–+GCN | TuMeke (industrial) | Feasible only as a coarse lean state or opt-in personal webcam coach |
| 19 | Headphones worn | O: low | 3 | 3–4 | +det | none found | Drifts towards attention inference |
| 20 | Tailgating | S: medium | 4–5 | 3 | +det, top-down camera, badge feed | Ambient, Genetec, Avigilon/Camio, Axis | Out of scope without an access-control integration |
| 21 | Smoking / vaping indoors | S/O: low | 4–5 | 4 | +det (small objects) | Dahua (thermal), niche | Low office value, disciplinary use |
| 22 | Screen distance | W: low–medium | 5 | 3 | face pipeline | none found | No validated method from room cameras |
| 23 | Drowsiness / eyes closed / yawning / sleeping at desk | W/S: low in general offices | 5 (at CCTV distance) | 5 | face pipeline | Hikvision, ACTi (sleep on duty) | Fatigue is a physical state under Recital 18, but attention/focus inference is likely banned and employer use is high-risk; limit any version to life-safety roles |
| — | Hand raising | none in offices | 3 | 2 | +GCN | none | Skip |

- **Suggested sequencing:** first, the zero-compute anonymous space features (ranks 1, 2, 5, 7, 9, 10), which suit facilities buyers and the lowest legal tier. Second, the single strongest safety alert (rank 3, person down) with an honest false-alarm protocol. Third, wellbeing metrics (rank 4, 12) delivered to the individual or aggregated with a minimum group size. Defer or decline 18–23.
- **What makes each "good enough":** for zone/count features, publish count error and zone-state accuracy per camera-day on the customer's own footage. For person-down, publish sensitivity on staged office falls and false alarms per camera-day on normal days. For activity events (drinking, eating), publish event-level F1 the same way Roomlog already does for phone use on MEVA.

### Gaps
- The value scores are judgements, not survey data. I found no buyer survey ranking these features for offices specifically (companion notes roi_pricing_buyers.md cover buyer criteria generally).
- No vendor publishes accuracy or false-alarm rates for any of the vendor-sold features above, so "vendor sells it" means only that it is offered, not that it works well.
