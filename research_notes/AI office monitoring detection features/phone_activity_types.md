# Phone activity types from ordinary office cameras: what can be inferred, how well, and where to stop

Research notes, status 26 November 2026. Scope: telling apart calling, texting/typing, scrolling (e.g. short-video feeds), watching video, gaming, taking photos, and phone-on-desk vs in-hand, from RGB video without seeing the screen. Tags used below: **[lab]** = academic result on a benchmark; **[vendor claim]** = marketing or vendor documentation; **[vendor-commissioned test]** = a third-party test paid for by one vendor; **[Roomlog]** = numbers from the project brief, not from an external source. Roomlog context from the brief: YOLO11 pose (COCO-17) + ByteTrack + COCO detector; "using a phone" F1 0.515 on MEVA (0.524 with hand check); calls 7 of 40 found, 10 false alarms; close laptop webcams often lose the wrists.

## 1. Which visual cues separate phone sub-activities, and what does research say about recognising them from RGB video?

### Takeaway
Research supports only a coarse split from third-person RGB: **phone at the ear (call) vs phone held in front and looked at (texting/using)**, plus left vs right hand in close in-car views. Finer cues (thumb scrolling vs typing vs tapping, portrait vs landscape, screen glow) are studied only at close range (hand-gesture cameras, security side-channel attacks), not as "phone sub-activity" classifiers from room cameras; no public third-person dataset labels scrolling vs texting vs watching video vs gaming. Head-pose deviation is the most robust signal on a front webcam, and talking on earbuds/headsets cannot be separated from ordinary talking without audio.

### Cited Findings
**What existing label sets actually separate (the de facto taxonomy)**
- MEVA's annotation taxonomy (36 activities) has exactly two phone activities, `person_talks_on_phone` and `person_texts_on_phone`; activities may co-occur on the same person — [MEVA Annotation Definitions (Kitware)](https://gitlab.kitware.com/meva/meva-data-repo/-/raw/40f68e52b0affbdceb31f0f61417433863ffdc8b/documents/MEVA-Annotation-Definitions.pdf)
- DMD (driver monitoring) labels "Talking on the phone (L/R)" and "Texting (L/R)" as distraction classes — [DMD site](https://dmd.vicomtech.org/)
- 100-Driver classes include #3 Talk with cellphone (left), #4 Talk with cellphone (right), #5 Texting (left), #6 Texting (right) — [Bianco/Celona/Napoletano, arXiv 2411.13181](https://arxiv.org/html/2411.13181v1)
- dBehaviourMD (DMD subset) uses the 10 StateFarm/AUC-DD classes plus side reaching, hands-free and switch gear (13 classes) — [DMD paper, arXiv 2008.12085](https://ar5iv.labs.arxiv.org/html/2008.12085)
- FPI-Det (2025) behaviour categories: "Calling, Using, Seated using, and using obliquely" (Fig. 2 names them playing, side playing, sit playing, calling — naming inconsistent in the paper); "merely holding a phone without any interaction" is explicitly not counted as use — [FPI-Det, arXiv 2509.09111](https://arxiv.org/html/2509.09111v1)
- CAP (Consented Activities of People, 1.45M clips, 512 fine-grained labels, 780 subjects, 33 countries) is filmed "looking slightly down on the scene from above, to model a security camera on the wall or ceiling"; the readable text mentions "talking on a cell phone" but the full label list (Fig. 4 / App. B.22) could not be read, so whether texting/scrolling/photo are separate labels is unconfirmed — [CAP, arXiv 2207.05182](https://ar5iv.labs.arxiv.org/html/2207.05182); [CAP GitHub](https://github.com/visym/cap)
- No camera dataset was found that labels texting, scrolling and video-watching separately; the closest is a smartphone **IMU** (motion-sensor) study that recorded scrolling, typing and watching videos while seated and walking — [MDPI Sensors 20(3):655](https://mdpi.com/1424-8220/20/3/655)

**Head pose / gaze**
- Becerra et al.: phone use in e-learning detected from webcam head-pose *deviation from the learner's own session average*; 120 learners; flagged events go to a human reviewer; "selection of mobile phone usage occurrences with a sensitivity over 90%" (no precision or false-alarm rate reported) — [arXiv 2405.15434v3](https://arxiv.org/abs/2405.15434v3)
- Studies report head flexion of roughly 33–45° during smartphone use (head flexion measured canthus–tragus vs vertical; neck flexion tragus–C7 vs vertical) — [ClinicalTrials.gov NCT07190937](https://clinicaltrials.gov/study/NCT07190937)
- A tech-neck patent uses 30° neck flexion from vertical as an example alert threshold — [USPTO 11837068](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11837068)
- Nauto frames distraction as a classification problem with classes such as "looking down" learned by a DNN rather than classic face/eye tracking — [Nauto engineering blog](https://www.nauto.com/blog/nauto-engineering-deep-learning-for-distracted-driver-monitoring)

**Hand and finger motion (thumb scroll vs type vs tap)**
- On-device hand-gesture recognition (Google): single RGB camera → 3D hand keypoints → classifier, real-time at 30 fps on phones; per-finger bent/straight from keypoint angles — [arXiv 2111.00038](https://arxiv.org/abs/2111.00038)
- Taps can be detected from thumb-tip to index-tip keypoint distance below a threshold (rapid sequential finger movements, close-range RGB) — [arXiv 1804.01174](https://arxiv.org/pdf/1804.01174)
- Dynamic gestures ("Swipe Up", "Pinch") from per-frame MediaPipe keypoint sequences fed to a second network — [arXiv 2010.13197](https://arxiv.org/pdf/2010.13197.pdf)
- These are mid-air gestures filmed close to the hand, not phone interaction filmed from a room camera; no paper was found that classifies scroll vs type vs tap on a held phone from third-person video.
- Security research shows typed content can be inferred from video *without seeing the screen*: a general video keystroke-inference attack using one commodity phone camera in public settings, "no pretraining, no keyboard knowledge" — [USENIX Security 2023, Yang et al.](https://www.usenix.org/conference/usenixsecurity23/presentation/yang-zhuolin); typing inferred from body movements visible in video calls — [Sabra et al., NDSS 2021](https://www.ndss-symposium.org/wp-content/uploads/ndss2021_3A-1_23063_paper.pdf); input recovered from filming only the *back* of a tablet (VISIBLE) — [Sun et al., NDSS 2016](https://www.eecis.udel.edu/~ruizhang/paper/sun-NDSS16.pdf); keystrokes from eye-movement video (EyeTell) — [Purdue/CNS 2017 paper](https://www.cs.purdue.edu/homes/chunyi/pubs/cns17-jin.pdf). This shows typing *rhythm* is visually separable at close range, but also that such video is privacy-sensitive.

**Talking without a phone (earbuds/headset, speakerphone)**
- Audio-visual active-speaker detection reaches ~94–95% mAP on AVA-ActiveSpeaker (LoCoNet 95.2%; UniCon+ 94.5%; ASDNet 93.5%) — [LoCoNet, arXiv 2206.10861](https://arxiv.org/pdf/2206.10861); [ASDNet, arXiv 2106.03932](https://ar5iv.labs.arxiv.org/html/2106.03932). Top systems use audio + video; visual-only mouth cues are confused by eating, expressions and holding objects — [AVA-ActiveSpeaker paper, arXiv 1901.01342](https://ar5iv.labs.arxiv.org/html/1901.01342)
- Samsara's mobile-usage detection covers "holding a phone to their ear without looking down" — i.e. fleet products key on the phone-at-ear pose, not on talking — [Samsara KB](https://kb.samsara.com/hc/articles/360057221352)
- Honorlock notes visual detection alone misses phones hidden off-camera that pair with earbuds or smartwatches — [Honorlock blog](https://honorlock.com/blog/proctoring-cell-phone-detection/)

**Hand-object contact (phone in hand vs on desk)**
- 100DOH (Shan et al., CVPR 2020): 131 days of footage, 100K annotated frames; output = hand box, side, contact state (none/self/other-person/portable object/non-portable object), and the object box; ~90% VOC AP for hand detection; getting side + state + object all right is "clearly harder"; tiny hands are harder (hand AP rises from 78.2% to 90.3% as hand scale goes from 10% to 20% of image) — [CVPR 2020 paper](https://openaccess.thecvf.com/content_CVPR_2020/papers/Shan_Understanding_Human_Hands_in_Contact_at_Internet_Scale_CVPR_2020_paper.pdf); [ar5iv](https://ar5iv.labs.arxiv.org/html/2006.06669)

### Inferences
- **Cue → sub-activity map** (strength from the evidence above):
  - *Call (handset)*: phone/hand at ear + head roughly level; well supported (every taxonomy has it). Roomlog's own rule is this, but it relies on wrist keypoints near the head.
  - *Texting / any active screen use*: phone in front of torso + head pitched down ~30°+ + hand-object contact + duration; well supported as one class ("texts_on_phone", "Using").
  - *Scrolling a short-video feed vs texting vs browsing*: would need thumb-motion rhythm (vertical swipes every few seconds vs dense taps) at finger resolution. Physically plausible (keystroke attacks prove finger motion is informative), but no dataset, no model, no accuracy figure exists for third-person cameras. Treat as not feasible from office cameras.
  - *Watching video*: landscape orientation + two-handed grip or phone propped + little finger motion + long dwell. No published detector; orientation could be read from the phone box aspect ratio when the phone is large in frame, but would confuse with gaming.
  - *Gaming*: landscape + two thumbs active + long dwell; indistinguishable from watching with a pause or from typing in landscape without finger-level keypoints.
  - *Taking a photo*: phone raised to eye level or above, held vertical facing away from the person, brief duration; plausible as a pose rule but no benchmark found.
  - *Phone on desk*: phone box on desk surface with no hand contact; feasible with a contact detector (100DOH-style) and is the main way to avoid false "use" alarms. FPI-Det's "holding without interaction ≠ use" is the closest benchmark notion.
  - *Headset/earbud call*: not separable from talking to a colleague without audio; audio is a different legal category (see Q7).
- **Screen glow** could in principle show active screen use in dim rooms (face lit from below), but no source was found; office lighting would usually swamp it.
- Duration/rhythm is the cheapest discriminator available to Roomlog today (track-level smoothing over seconds): a call is long with a static ear-pose; a glance at a notification is a few seconds.

### Gaps
- No public third-person RGB dataset or paper distinguishing scrolling vs texting vs video vs gaming was found; no accuracy figures exist for those splits.
- No source on portrait-vs-landscape detection, screen-glow cues, or grip (one vs two hands) as classifiers for phone sub-activities.
- CAP's full phone label list (e.g., whether "takes photo with phone" exists) could not be read.

## 2. Datasets and models: what is available, and what accuracy is reported for texting vs calling vs other?

### Takeaway
Driver-monitoring datasets give high *same-camera* accuracy (DMD ~92–94% top-1 over 13 classes [lab]) but per-class texting/calling numbers are rarely published, and accuracy collapses across camera views (Drive&Act 78.6% → 26.3%; 100-Driver leave-one-camera-out 8.6–62.5% [lab]). For office cameras the useful datasets are FPI-Det (phone + face + "in use", workplace scenes), MEVA (talks vs texts on phone, the benchmark Roomlog already scores on), SCB/classroom sets, and CAP. Whole-body keypoints give only ~61–66 hand AP even on COCO-WholeBody, so finger-level cues are unreliable at office distances.

### Cited Findings
**Driver-monitoring datasets [lab]**
- DMD: 41 hours of RGB, depth and IR video, three cameras (face frontal, hands from behind, body from left side); dBehaviourMD uses only the side-view D435 camera — [DMD paper, arXiv 2008.12085](https://ar5iv.labs.arxiv.org/html/2008.12085)
- dBehaviourMD top-1 (13 classes, overall, no per-class): RGB 2D Inception-v3 93.2/91.8 (4/8 segments); MobileNet-v2 88.7/89.9; 3D-ResNeXt 91.6; 3D-MobileNet-v2 90.3; IR 3D-MobileNet-v2 92.7; RGB+IR+Depth fusion 93.7; deployed model MobileNet-v2 via OpenVINO; no per-class texting/calling figures and no texting-vs-calling confusion reported — [DMD paper](https://ar5iv.labs.arxiv.org/html/2008.12085)
- 100-Driver: 470K+ images, 4 cameras, 100 drivers, 79 hours, 5 vehicles; cross-modality, cross-view and cross-vehicle protocols — [100-Driver (IEEE T-ITS)](https://ieeexplore.ieee.org/document/10077451); [project PDF](https://100-driver.github.io/img/TITS_100_Driver.pdf)
- 100-Driver leave-one-camera-out top-1 (DBMNet, day D1–D4 / night N1–N4): 32.37, 62.51, 50.99, 11.29 / 31.95, 49.19, 19.39, 8.63; best prior baselines lower (e.g., GhostNet 21.54/57.89/33.79/8.85). Per-class: in N2 "Talk with cellphone" left/right both ≥70%; in N4 "Talk with cellphone (right)" 44%; in D1 predictions are strongly biased to "Hair/Makeup" — [arXiv 2411.13181](https://arxiv.org/html/2411.13181v1)
- Drive&Act: NIR video from six viewpoints; fine-grained classes include interacting_with_phone; DINOv2 probe top-1 78.55% on the trained view (inner mirror) vs 26.28% mean on unseen views (CLIP 25.25%); accuracy drops as camera-pose distance grows — [T-Mask, arXiv 2508.16207](https://arxiv.org/html/2508.16207v1); [Drive&Act ICCV 2019](https://openaccess.thecvf.com/content_ICCV_2019/papers/Martin_DriveAct_A_Multi-Modal_Dataset_for_Fine-Grained_Driver_Behavior_Recognition_in_ICCV_2019_paper.pdf)
- Cross-dataset generalisation between State Farm, AUC-DD and 100-Driver is a research problem in itself (Score-Softmax work) — [Duan et al., arXiv 2310.05202](https://arxiv.org/html/2310.05202v1)
- Zero-shot CLIP (ViT-L/14@336) on SAM-DD 10 classes (incl. texting/talking either hand): top-1 66.5% (DriveCLIP) → 75.9% (decoupled prompts); binary safe-vs-distracted false-negative rate 32.6% → 10.9%; "right" was removed from right-hand prompts because of "asymmetric sensitivity to laterality" — [arXiv 2601.08467](https://arxiv.org/html/2601.08467v1)

**Office/classroom/public phone datasets [lab]**
- FPI-Det: 22,879 images (18,800/1,730/2,349 split), 29,279 faces, 10,255 phones; workplace, education, transportation, public scenes; phone-in-use label; test phone AP@0.5: YOLO11-n 91.0, YOLO11-m 91.9, YOLO11-x 91.7, YOLOv8-x 92.4; phone AP@0.5:0.95 65.9–71.0; DETR 57.3, Deformable DETR 68.9; YOLO11-n 277.8 FPS; phones can be ~20×20 px; "workplace environments with stable lighting yield the highest accuracy, while transportation scenes are the most challenging" (no per-scene numbers); errors: false positives on tablet-like objects, misses on tiny/occluded phones; dataset licence not stated; code at github.com/KvCgRv/FPI-Det — [arXiv 2509.09111](https://arxiv.org/html/2509.09111v1)
- SCB-Dataset3 (classroom): 5,686 images, 45,578 labels, six behaviours incl. using a phone — [arXiv 2310.02522](https://arxiv.org/pdf/2310.02522)
- Student-behaviour set: 3,373 images, 9,659 instances, "Using Phone" label; YOLOv8–v12 and RT-DETR evaluated — [EUDL AIRO 11141](https://eudl.eu/pdf/10.4108/airo.11141)
- Surveillance study: YOLOv8 phone detection 85.89% mAP@50 (search-snippet figure, paper not opened) — [arXiv 2507.01590](https://arxiv.org/pdf/2507.01590)
- Small YOLOv5 smartphone set (1,038 images): 77.7% mAP, 93.2% precision, 71.7% recall — [IJID 2022](https://ejournal.uin-suka.ac.id/saintek/ijid/article/view/3766)
- MEVA: `person_talks_on_phone`, `person_texts_on_phone` among 36 activities — [MEVA definitions](https://gitlab.kitware.com/meva/meva-data-repo/-/raw/40f68e52b0affbdceb31f0f61417433863ffdc8b/documents/MEVA-Annotation-Definitions.pdf); no public per-activity ActEV scores for these two classes were found.

**Keypoint models**
- RTMW (whole-body, 133 keypoints) on COCO-WholeBody: RTMW-l 70.2 whole-body AP; hand AP 66.3 (l, 384×288) / 66.4 (x); 61.0 hand AP for x at 256×192; face AP 84.4–88.4 — [RTMW, arXiv 2407.08634](https://arxiv.org/pdf/2407.08634)
- MediaPipe-style hand pipelines run 30 fps on phones from a single RGB camera — [arXiv 2111.00038](https://arxiv.org/abs/2111.00038)

### Inferences
- The only sub-activity split with an established benchmark and decent accuracy is **talk vs text (± hand side)**, and it is measured almost entirely in cars with fixed, close, frontal/side cameras. Expect much lower numbers in offices: different viewpoint, smaller people, more occlusion by monitors and desks.
- The cross-view results (Drive&Act ~3× drop; 100-Driver as low as 8.6%) mean a model trained on one camera placement will not transfer to a customer's ceiling or corner camera without site data. For Roomlog, rule-based geometry on keypoints + phone box (current design) transfers better than a learned clip classifier trained on driver data.
- MEVA already contains talks-vs-texts labels, so Roomlog can score a two-way phone split on the same benchmark it reports today — the cheapest honest evaluation path.
- FPI-Det is the best fine-tuning source for the phone detector in office scenes (workplace subset, "in use" label, YOLO11 baselines at ~91–92 phone AP50), but its licence is unstated, so commercial use needs checking.
- Hand AP ~61–66 on COCO-WholeBody (people usually larger than in office CCTV) means 21-point hand keypoints at office distance will be noisy; thumb-motion classification is out of reach on wall/ceiling cameras and marginal on a close webcam where the phone is often below the frame.
- Temporal video models (SlowFast, X3D, VideoMAE) appear in driver work mainly as 3D-CNN baselines (DMD 3D-MobileNet ≈ 2D models); no evidence that they solve the fine split better than 2D models plus temporal pooling.

### Gaps
- No per-class texting vs calling accuracy or confusion matrix was retrievable for State Farm, AUC-DD, DMD or 100-Driver (the 100-Driver PDF exceeded fetch limits; confusion matrices are images).
- EPIC-Kitchens hand-object annotations and SlowFast/VideoMAE/X3D results on phone classes were not researched in this session.
- FPI-Det phone AP by object size and per-scene numbers are not reported in the paper.
- State Farm class list taken from DMD paper's reference to "the 10 StateFarm/AUC DD classes"; the Kaggle page itself was not opened.

## 3. How can small-object phone detection be improved, and what gains are reported?

### Takeaway
Dedicated phone training data gives the biggest jump (COCO "cell phone" is weak; FPI-Det-trained YOLO11 reaches ~91–92 phone AP50 in-domain [lab]); slicing (SAHI) adds roughly +5–7 AP at inference and +13–15 AP with sliced fine-tuning, but on aerial datasets, not phones. Person/hand-crop zoom and hand-object contact detection are sound but lack phone-specific AP numbers.

### Cited Findings
- SAHI (slicing-aided inference): +6.8, +5.1, +5.3 AP for FCOS, VFNet, TOOD on VisDrone/xView; with slicing-aided fine-tuning cumulative +12.7, +13.4, +14.5 AP — [Akyon et al., arXiv 2202.06934](https://arxiv.org/abs/2202.06934v2)
- ASAHI (adaptive slicing): +1.7% mAP over SAHI and 20–25% faster; 56.8% mAP50 on VisDrone2019-DET-val — [arXiv 2604.19233](https://arxiv.org/abs/2604.19233)
- FPI-Det phone detector baselines (dedicated face+phone training): YOLO11-n 91.0 phone AP@0.5, 65.9 AP@0.5:0.95, 277.8 FPS; tiny (~20×20 px) and occluded phones remain the main misses; tablet-like objects cause false positives — [arXiv 2509.09111](https://arxiv.org/html/2509.09111v1)
- Hand detection scale sensitivity: hand AP 78.2% → 90.3% as hand size goes from 10% to 20% of image scale — [100DOH, ar5iv 2006.06669](https://ar5iv.labs.arxiv.org/html/2006.06669)
- Hand-object contact detection (100DOH) gives hand box + contact state + object box; ~90% VOC AP hand detection; full-state correctness is much harder — [CVPR 2020 paper](https://openaccess.thecvf.com/content_CVPR_2020/papers/Shan_Understanding_Human_Hands_in_Contact_at_Internet_Scale_CVPR_2020_paper.pdf)
- Industrial "phone in restricted zone" systems pair YOLOv8 detection with a ResNet-50 classifier stage — [Frontiers in Computer Science 2025](https://www.frontiersin.org/journals/computer-science/articles/10.3389/fcomp.2025.1535775/full)

### Inferences
- Practical order for Roomlog: (1) fine-tune the phone detector on FPI-Det (workplace subset) + own frames — largest expected gain; (2) run the detector on upscaled **person crops** around tracked people (pose already gives the box), which acts like targeted SAHI without slicing the whole frame; (3) add a hand-region crop around wrist keypoints for a second-pass phone/contact check; (4) use a two-stage verifier (crop classifier "phone in use / not") to cut tablet/remote false positives, mirroring the Frontiers YOLO + ResNet design.
- Slicing gains are reported on drone imagery with many tiny objects; gains for a single phone per person in an office are likely smaller and cost N× inference per slice — person-crop zoom is cheaper.
- Phone-on-desk vs in-hand needs contact reasoning (hand box overlap or a 100DOH-style contact head), not just a phone box.

### Gaps
- No published AP gain specifically for phones from SAHI, person-crop zoom or hand-crop zoom was found.
- COCO per-class AP for "cell phone" for YOLO11 was not retrieved (only qualitatively known as weak).

## 4. How does camera angle change what is feasible?

### Takeaway
Angle is the dominant factor: learned models lose most of their accuracy on unseen views ([lab] Drive&Act 78.6% → 26.3% top-1; 100-Driver 8.6–62.5% cross-camera), and fleet vendors require the face and torso to be clearly visible. Front views support head pose + call detection; side views give the best texting/calling separation; ceiling/top-down views can see the phone screen-side but lose the head-to-ear relation; back views cannot separate sub-activities.

### Cited Findings
- Drive&Act cross-view: trained on inner-mirror view 78.55% vs unseen views 26.28% (DINOv2 probe); "SE(3) distance" between camera poses predicts difficulty — [T-Mask, arXiv 2508.16207](https://arxiv.org/html/2508.16207v1)
- 100-Driver leave-one-camera-out: as high as 62.51% (D2) and as low as 8.63% (N4) top-1; night views worse — [arXiv 2411.13181](https://arxiv.org/html/2411.13181v1)
- Cross-view/cross-modal domain adaptation is reported to raise Drive&Act RGB top-1 by almost 50% over its baseline (relative; search-snippet figure) — [arXiv 2511.12196](https://arxiv.org/html/2511.12196v1)
- DMD chose a side-view body camera for its behaviour model (texting/calling classes) — [DMD paper](https://ar5iv.labs.arxiv.org/html/2008.12085)
- Samsara: detection requires that the "driver face and torso must be clearly visible" to the inward lens; detection "not guaranteed"; false positives acknowledged — [Samsara KB](https://kb.samsara.com/hc/articles/360057221352)
- CAP films from slightly above "to model a security camera on the wall or ceiling" — [CAP](https://ar5iv.labs.arxiv.org/html/2207.05182)
- FPI-Det: workplace scenes easiest, transportation hardest (qualitative) — [arXiv 2509.09111](https://arxiv.org/html/2509.09111v1)
- Becerra et al. used webcam head-pose deviation (front view) for phone-use flags with >90% sensitivity after human review — [arXiv 2405.15434](https://arxiv.org/abs/2405.15434v3)

### Inferences (feasibility per angle for an office monitor)
| Angle | Phone visible? | Call (at ear) | Texting/using | Sub-types (scroll/video/game) | Main failure modes |
|---|---|---|---|---|---|
| Close front webcam (laptop) | Often below frame | Feasible: hand/phone at ear is in frame even when wrists are not | Head pitch-down + gaze off screen as proxy; phone often unseen | Not feasible | Wrists out of view (Roomlog's known gap); looking at notes/keyboard looks like phone use |
| Wall camera, front-oblique (typical CCTV) | Small (≈20–40 px) | Feasible with wrist + phone near head | Feasible (phone in front + head down + duration) | Not feasible | Monitor occlusion, tiny phone, tablets/remotes |
| Side view | Good profile of arm and phone | Best | Best (arm-forearm geometry, head tilt) | Landscape vs portrait sometimes visible | Far-side hand occluded by body |
| Ceiling / top-down | Phone face often visible from above | Weak (ear contact hidden by head) | Feasible (phone in hands over lap/desk) | Orientation visible; content never interpretable at office resolution | Pose models trained on frontal people degrade; head pose ambiguous |
| Back view | Hidden by body | Partial (elbow raised to head) | Not reliable | Not feasible | Everything occluded |

- A rule-based approach on keypoints + phone box tolerates viewpoint changes better than learned clip classifiers, which is consistent with the cross-view collapses above; any learned component should be calibrated per installation.
- Night/IR footage is harder (100-Driver N-columns lower), relevant for after-hours IP cameras.

### Gaps
- No office-specific (desk, monitor occlusion) cross-view study was found; table above is an inference from driver and classroom evidence.
- Mapping of 100-Driver D1–D4 to physical camera positions is not stated in the DBMNet paper.

## 5. Can vision-language models recognise "scrolling a feed" vs "texting" vs "calling" from short clips?

### Takeaway
No benchmark tests VLMs on scrolling vs texting vs calling. Evidence on fine-grained human actions is weak: GPT-4o 44.7% vs human experts 82.0% (ExAct), best models ~48–50% on FAVOR-Bench, and driver-activity VLMs "struggle with subtle distinctions" between similar actions [lab]. Default 1 fps sampling cannot see thumb rhythm. VLMs are plausible as an offline second-stage verifier for coarse "phone at ear / phone in hand / no phone", not as a real-time sub-type classifier.

### Cited Findings
- ExAct (expert physical-skill video QA, 3,521 pairs): GPT-4o best at 44.70% vs 82.02% for human experts; evaluated models include Gemini 2.5 Pro, GPT-4.1, Qwen2.5-VL, InternVL2.5, LLaVA-OneVision, PerceptionLM — [arXiv 2506.06277](https://arxiv.org/html/2506.06277v1)
- FAVOR-Bench (fine-grained motion): Gemini-1.5 49.87% best overall; Qwen2.5-VL-72B 48.14% best open model — [arXiv 2503.14935](https://arxiv.org/html/2503.14935v1)
- ActionAtlas (domain actions, multiple choice): chance 20.91%; Qwen2-VL-7B ~30.24%; GPT-4o 45.52% — [arXiv 2410.05774](https://arxiv.org/html/2410.05774v1)
- VideoNet: a fine-tuned open 4B model surpasses all Gemini models on domain-specific action recognition — [VideoNet paper](https://homes.cs.washington.edu/~mrsalehi/papers/videonet.pdf)
- Drive&Act activity-description benchmark (2026): Video-LLaVA, PerceptionLM, InternVideo2.5 zero-shot fine-grained ACCR 25.64 / 45.36 / 48.88; InternVideo2.5 fine-tuned 79.77; ~1 fps sampling; models "struggle with recognizing subtle distinctions between semantically similar fine-grained actions"; no per-class phone results; latency not reported — [arXiv 2606.02273](https://arxiv.org/html/2606.02273v1)
- InCarEmo: Qwen2.5-VL-3B and GPT-4o zero-shot showed "limited effectiveness" on distraction and F1 < 40% on fatigue (search-snippet figure, paper not opened) — [arXiv 2607.14683](https://arxiv.org/pdf/2607.14683)
- A UFES master's thesis reports GPT-4V 90.9% accuracy for "using cellphone" on the public DMD (recall 76.6%, precision 92.1%) and 95.7% on a private set (search-snippet figures; the thesis page could not be fetched to confirm) — [UFES PPGI thesis page](https://informatica.ufes.br/en/pos-graduacao/PPGI/thesis-details?id=22841)
- Earlier qualitative GPT-4V probe recognised in-vehicle phone calls in examples (no metrics) — [arXiv 2404.09690](https://arxiv.org/pdf/2404.09690); CLIP-based DriveCLIP zero-shot/linear-probe on naturalistic driving video — [arXiv 2306.10159](https://arxiv.org/pdf/2306.10159)
- Gemini API video: default 1 fps sampling, configurable up to 24 fps; ~100 tokens per second of video at default (low) media resolution, ~300 at high; "fast action sequences might lose detail due to the 1 FPS sampling rate" — [Google AI Studio docs, video understanding](https://aistudio.google.com/docs/video-understanding)

### Inferences
- Thumb scrolling (swipe every 1–3 s) vs typing (several taps per second) is a temporal-frequency difference that 1 fps sampling cannot capture; raising fps raises token cost linearly (e.g., 10 fps ≈ 10× tokens). Combined with small phones in office frames, VLM sub-typing is not credible.
- Rough cost order (inference): at ~100 tokens/s, a 10 s clip ≈ 1,000 input tokens per person-event; continuous cloud analysis of every desk is expensive and sends employee video off-site (contradicts Roomlog's local-only design). A local Qwen2.5-VL-3B/7B or InternVL-class model could verify flagged events (e.g., 1 clip per detected "phone" event) on a GPU, but no latency figures for this use were found.
- A fine-tuned small model beats large zero-shot VLMs on narrow action sets (VideoNet, Drive&Act fine-tuning 48.9 → 79.8 ACCR), so if Roomlog ever wants a learned verifier, fine-tuning a small model on its own labelled events beats prompting a large one.

### Gaps
- No benchmark or demo found for VLMs on scrolling-feed vs texting vs calling; no latency/cost measurements for local VLMs on this task (Qwen3-VL, SmolVLM, Florence-2 not covered by any found evaluation).
- UFES thesis and InCarEmo numbers come from search snippets, not opened documents.

## 6. What do commercial products detect, and how accurate do they claim to be?

### Takeaway
Fleet, proctoring and factory products detect **"handheld phone use"** with at most two or three scenario variants (phone to ear, texting with phone raised, texting in lap); none was found that claims to classify content (reels, games, video). Accuracy figures are vendor claims or vendor-commissioned tests, and the best-known comparative test (VTTI 2023) underlies marketing claims that an arbitrator reportedly ruled "literally false". Every serious vendor keeps a human reviewer in the loop.

### Cited Findings
- Samsara (dual-facing AI dash cam): "Mobile Usage" detection includes holding a phone to the ear without looking down; needs face and torso clearly visible; false positives acknowledged; detection "not guaranteed" [vendor claim] — [Samsara KB](https://kb.samsara.com/hc/articles/360057221352); "high-accuracy" marketing language [vendor claim] — [Samsara FAQ](https://samsara.com/guides/fleet-faq/can-ai-dash-cams-detect-distracted-driving-behaviors); Eurovia USA saw 80% fewer mobile-usage events 30 days after in-cab alerts (behaviour change, not detector accuracy) [vendor claim] — [Samsara customer story](https://www.samsara.com/customers/eurovia-usa)
- Lytx: ">95% accuracy across more than 60 risky driving behaviours" (2020) and "average accuracy is 95% or greater" on a labelled sample (2021); detections combined with professional human review; "133% more handheld device use" identified (more events, not accuracy) [vendor claim] — [Lytx press release 2020](https://www.lytx.com/en-us/news-events/press-release/2020/lytx-supercharges-its-video-telematics-with-enhanc); [Lytx blog](https://www.lytx.com/blog/not-all-video-telematics-ais-are-created-equal)
- VTTI 2023 benchmark (sponsored by Motive): phone-call detection Motive 95%, Samsara 38%, Lytx 28%; texting with phone at 45° Motive 92%, Samsara 46%, Lytx 18%; texting in lap Motive 54%, Samsara 15%, Lytx 8%; report revised 23 Oct 2025 [vendor-commissioned test] — [VTTI report, VTechWorks](https://vtechworks.lib.vt.edu/bitstreams/6d4b6449-5654-40df-8351-338184bab4d4/download); summary via search of [ForConstructionPros](https://www.forconstructionpros.com/home/article/22908282/vtti-study-shows-the-most-effective-ai-dashcam-for-fleet-safety) (numbers not re-verified against the PDF)
- Motive's own comparison page now carries a disclaimer that its statements based on the Strategy Analytics and VTTI tests were "ruled by a duly authorized Arbitrator to be literally false" — [Motive comparison page](https://gomotive.com/products/dashcam/fleet-dash-cam-comparison/); a JAMS arbitrator awarded Samsara $30.3M and a permanent injunction over the claims (the award itself is confidential) — [FleetOwner](https://www.fleetowner.com/technology/article/55363995/motive-vs-samsara-itc-finds-no-patent-infringement-but-dashcam-study-must-come-down); [FreightWaves](https://www.freightwaves.com/news/samsara-motive-lawsuit-arbitration-award-itc-ruling-2026); [TTNews](https://www.ttnews.com/articles/motive-false-claims-samsara)
- Nauto: VTTI test commissioned by Nauto (Dec 2024) mimicking the 2023 protocol reports 100% detection for texting at 45°, texting in lap and phone calls, day and night; time-to-alert 3.6 s / 3.2 s / 4.7 s; VTTI "does not endorse any products"; no false-positive rate reported [vendor-commissioned test] — [FleetMaintenance](https://fleetmaintenance.com/equipment/safety-and-technology/article/55279127/nauto-2024-vtti-ai-dash-cam-benchmark-study-finds-nauto-has-fastest-detection); [WorkTruck](https://www.worktruckonline.com/news/nauto-demonstrates-strong-performance-in-distracted-driving-detection-and-alert-timing); CEO: "Most of our mature algorithms are well over 99% accuracy" [vendor claim] — [CNBC](https://www.cnbc.com/id/105867064)
- Honorlock (exam proctoring): flags visible handheld devices, detects nearby Apple devices, routes suspected phone use to a live human proctor; 71% of its proctored-exam violations involve phones/secondary devices (share of violations, not accuracy) [vendor claim] — [Honorlock](https://honorlock.com/proctoring-cell-phone-detection/); no Proctorio phone-accuracy data found.
- Factory/"no-phone zone" analytics (e.g., Mikshi AI): detects phone use in designated zones, alerts supervisors, tracks repeat violations; "30–50% fewer distraction incidents" unsourced [vendor claim] — [Mikshi](https://mikshi.mantratec.com/usecase/mobile-phone-usage-detection); a YOLO11-pose student/industry project reports precision still needs improvement — [blog](https://burhanuddin6.github.io/blogsite/posts/real-time-mobile-usage-detection-in-industrial-settings)
- LightMetrics: not researched in this session.

### Inferences
- The market's sub-types (phone at ear, phone raised in front, phone in lap) map onto Roomlog's existing "on a call" and "using a phone" plus a possible "phone low / in lap" variant — nothing finer is sold even by fleet leaders with close, fixed, face-on cameras.
- Fleet accuracy claims do not transfer to offices: in-cab cameras are ~0.5–1 m from a seated subject whose position is fixed; office CCTV is several metres away at arbitrary angles.
- Human review of flagged events is the norm (Lytx, Honorlock, Becerra et al.), which is also what EU law expects before any consequence for a worker.
- Roomlog's honest MEVA F1 (0.515) is not comparable to "95%+" vendor numbers; if published, the site should say why (public benchmark, distant cameras, no human review).

### Gaps
- No independent (non-sponsored) accuracy evaluation of any commercial phone detector was found; the VTTI PDF was not opened.
- No vendor was found detecting "watching video", "gaming", "scrolling social media" or photo-taking as separate events.

## 7. Ethical and legal limits on inferring phone-use type ("reels", leisure) at work

### Takeaway
The camera never sees screen content, so any "reels/leisure" label is a guess about content and intent, not an observation — it would be inaccurate and invites the reading of intent inference. Under EU law per-person phone-activity logging is already employee behaviour monitoring (DPIA, legitimate-interest test, works-council co-determination, likely AI Act high-risk); adding content-type guesses increases intrusiveness without improving the evidence. Fine-grained hand video also creates a keystroke side-channel. (Fuller analysis: earlier `legal_limits.md` in the feature-roadmap research.)

### Cited Findings
- EDPB 3/2019 para. 129: video solutions "should not provide functions that are not necessary (e.g., … zoom capability, … analysis and audio recordings). Functions provided, but not necessary, must be deactivated" — [EDPB Guidelines 3/2019 PDF](https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_201903_video_devices_en_0.pdf)
- EDPB para. 38: people expect freedom from monitoring in leisure/recovery areas and "where individuals stay and/or communicate, such as sitting areas" — [EDPB Guidelines 3/2019 PDF](https://www.edpb.europa.eu/sites/default/files/files/file1/edpb_guidelines_201903_video_devices_en_0.pdf)
- AI Act Art. 3(39) defines emotion recognition as inferring "emotions or intentions" from biometric data; Art. 5(1)(f) bans it in workplaces; Recital 18 excludes "the mere detection of readily apparent expressions, gestures or movements" unless used to infer emotions — [AI Act Art. 3](https://artificialintelligenceact.eu/article/3/); [Recital 18](https://artificialintelligenceact.eu/recital/18/)
- AI systems that monitor and evaluate worker behaviour are high-risk under Annex III 4(b) — [Annex III](https://artificialintelligenceact.eu/annex/3/)
- Germany § 87(1) no. 6 BetrVG: works-council co-determination for technical devices capable of monitoring behaviour or performance — [recordinglaw.com summary](https://www.recordinglaw.com/germany/recording-law/workplace-surveillance/)
- H&M fined €35.3m for profiling employees' private lives — [EDPB national news](https://www.edpb.europa.eu/news/national-news/2020/hamburg-commissioner-fines-hm-353-million-euro-data-protection-violations_et)
- Video of hands/body can reveal typed content without seeing the screen — [USENIX Security 2023](https://www.usenix.org/conference/usenixsecurity23/presentation/yang-zhuolin); [NDSS 2021](https://www.ndss-symposium.org/wp-content/uploads/ndss2021_3A-1_23063_paper.pdf)

### Inferences
- "Holding a phone", "phone at ear", "phone on desk" are readily apparent gestures (outside the emotion ban). Labels like "scrolling reels", "leisure use", "distracted", "slacking" claim knowledge of content or intent the camera does not have; they would be unreliable (Q1–Q5 show no method exists) and push toward the intent-inference and profiling readings.
- Personal phones may carry private, union, medical or family communication; a content-type label at work is the kind of private-life profiling regulators have fined.
- Product implications: keep phone sub-types to observable pose states; aggregate by default; per-feature off switches; no hand zoom or stored high-res hand crops (keystroke side-channel); no audio for headset-call detection; human review before any consequence; works-council information pack.

### Gaps
- No regulator guidance specific to inferring personal-device *content type* by camera was found; reasoning is from general video and AI Act provisions (see `legal_limits.md` for verification status of each source).

## 8. Decision summary: which phone sub-activities should an office monitor detect?

### Takeaway
Detect only observable states: **phone at ear (handset call)**, **phone in hand and looked at (active use)**, and optionally **phone on desk / not held** as a negative. Do not detect scrolling-vs-texting, video, gaming or "reels" — no dataset, model or vendor supports it from office cameras, and it is the ethically weakest category. Improve what exists (phone detector, person/hand crops, contact check, duration logic, head pitch on webcams) and measure on MEVA's talks/texts labels.

### Cited Findings
- Benchmarked taxonomies stop at talk vs text (± hand side): MEVA, DMD, 100-Driver, State Farm-derived sets — [MEVA](https://gitlab.kitware.com/meva/meva-data-repo/-/raw/40f68e52b0affbdceb31f0f61417433863ffdc8b/documents/MEVA-Annotation-Definitions.pdf); [DMD](https://dmd.vicomtech.org/); [arXiv 2411.13181](https://arxiv.org/html/2411.13181v1)
- FPI-Det separates in-use from passive holding and gives workplace phone training data (YOLO11 ~91–92 phone AP50 in-domain) — [arXiv 2509.09111](https://arxiv.org/html/2509.09111v1)
- Commercial practice: phone to ear / texting raised / texting in lap only — [VTTI report](https://vtechworks.lib.vt.edu/bitstreams/6d4b6449-5654-40df-8351-338184bab4d4/download); [Samsara KB](https://kb.samsara.com/hc/articles/360057221352)
- Head-pose deviation flags phone use from a front webcam with >90% sensitivity under human review — [arXiv 2405.15434](https://arxiv.org/abs/2405.15434v3)

### Inferences
| Sub-activity | Recommend? | Feasibility from office cameras | How (for Roomlog) |
|---|---|---|---|
| On a call, handset at ear | Yes (exists) | Medium; best on side/front-oblique | Phone or hand box near head keypoints (ear/eye), not only wrist; add hand detector at head; ≥ N seconds dwell; webcam: hand-at-ear without wrist |
| Using phone (in hand, looked at) | Yes (exists) | Medium on wall cams; webcam needs head-pitch proxy | Fine-tune phone detector on FPI-Det workplace + own data; person-crop zoom; contact check; head pitch ≥ ~30° below baseline |
| Phone on desk / held but idle | Yes, as suppressor | Medium | Phone box on desk with no hand contact → not "use" (reduces false alarms) |
| Speakerphone (phone held flat in front, talking) | No | Low; looks like "using" | Would need audio or mouth movement; skip |
| Headset/earbud call | No | Not separable from talking without audio | Skip; audio raises legal bar |
| Texting vs scrolling vs browsing | No | Not feasible (finger-level, no data) | — |
| Watching video / gaming (landscape) | No | Not feasible reliably; orientation only when phone is large in frame | — |
| Taking a photo | Maybe later, if a customer has a security reason (e.g., confidential areas) | Low–medium; pose rule (phone raised at eye level, brief) | Would need own labelled data; frame as "phone raised" not "photographing" |
| "Reels"/leisure/content type | Never | Camera cannot see content | — |

- Evaluation: score "talks" vs "texts" separately on MEVA (both labels exist) and report per-angle results; report false alarms per hour, not only F1.

### Gaps
- No office-camera benchmark exists for any phone sub-type beyond MEVA's two labels; feasibility ratings above are inferences from driver, classroom and generic action-recognition evidence.
