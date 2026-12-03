# Face recognition and identity without faces for a camera-based office monitor (Roomlog)

Research notes, status 26 November 2026. Scope: adding named check-in/check-out, attendance and named activity logs to Roomlog (local Python, YOLO11 pose + ByteTrack, anonymous per-video track IDs, no video kept by default). Law is covered in depth in `research_notes/AI office monitoring feature roadmap/legal_limits.md`. Here it appears only where it changes the design. NIST leaderboard figures were extracted from the data tables embedded in the NIST pages, downloaded on 26 Nov 2026. Speed figures marked "measured here" come from a benchmark run in this session on the user's Apple M1 Pro. None of this is legal advice.

## 1. Open-source face recognition stacks usable locally (2025–2026): licences, sizes, speed

### Takeaway
The best-known open face stack, InsightFace (buffalo_l, antelopev2), has MIT code, but **every pretrained InsightFace model is for non-commercial research only**. A product needs a paid licence (recognition-oss-pack@insightface.ai). The cleanly permissive options are OpenCV's YuNet detector (MIT) + SFace recogniser (Apache 2.0) and dlib's ResNet face model (CC0). AdaFace has MIT code, but its weights carry no stated licence and were trained on datasets with their own terms. DeepFace is an MIT wrapper whose models "inherit" their own licences. On CPU, detection plus embedding is cheap: about 10 ms per face crop and 9–47 ms per frame on an M1 Pro (measured here). Speed is not the bottleneck. Licence and image quality are.

### Cited Findings
**InsightFace (ArcFace family, SCRFD detector)**
- Code is MIT: "There is no limitation for both academic and commercial usage." The training data and the models trained on it "are available for non-commercial research purposes only". Models auto-downloaded by the Python library "follow the above license policy". — [InsightFace README](https://github.com/deepinsight/insightface)
- **LICENCE RESTRICTION:** "The pretrained models provided with this library are for non-commercial research only, whether downloaded automatically or manually." Model licences apply separately from the library's MIT licence. — [InsightFace python-package README](https://github.com/deepinsight/insightface/tree/master/python-package)
- Commercial licensing contacts (README update dated 2025-11-24): open-sourced recognition models such as buffalo_l via recognition-oss-pack@insightface.ai; the InspireFace SDK and "advanced recognition models" via contact@insightface.ai. — [InsightFace README](https://github.com/deepinsight/insightface)
- Recent releases: InsightFace 2.0 (2026-09-09) adds "an optional RGB liveness addon" and PrivateFrame local blur/mosaic redaction. InsightFace 2.1 (2026-10-03) adds PersonAnalysis with person detection, face recognition and body ReID. InsightFace Server (2026-07-27) adds INT8 embedding quantisation. InspireFace, a C/C++ SDK, appeared 2024-05-04. — [InsightFace README](https://github.com/deepinsight/insightface)
- Model packs and sizes: buffalo_l = SCRFD-10GF + ResNet50@WebFace600K, 326 MB (the default). buffalo_m 313 MB. buffalo_s = SCRFD-500MF + MobileFaceNet@WebFace600K, 159 MB. buffalo_sc 16 MB (same recogniser as buffalo_s). antelopev2 = SCRFD-10GF + ResNet100@Glint360K, 407 MB. Cheetah packages "carry a non-commercial grant" and must keep the signed MODEL.LICENSE. — [InsightFace model zoo](https://github.com/deepinsight/insightface/blob/master/python-package/docs/model_zoo.md)
- Accuracy: buffalo_l scores LFW 99.83, CFP-FP 99.33, AgeDB-30 98.23, IJB-C(E4) 97.25, MR-ALL 91.25. buffalo_s scores LFW 99.70, IJB-C(E4) 95.02, MR-ALL 71.87. — [InsightFace model zoo](https://github.com/deepinsight/insightface/blob/master/python-package/docs/model_zoo.md)
- Runtime: ONNX Runtime on CPU by default, with provider priority CoreML → CUDA → CPU (CoreML compile caches are reused), so Apple Silicon is supported via CoreML. — [InsightFace python-package README](https://github.com/deepinsight/insightface/tree/master/python-package)

**AdaFace (CVPR 2022)**
- The repository is MIT-licensed. The README states no separate licence for the pretrained weights, which are hosted on Google Drive. — [AdaFace GitHub](https://github.com/mk-minchul/AdaFace)
- Reported IJB-C TAR@FAR=0.01%: R18@WebFace4M 94.99, R50@WebFace4M 96.98, R100@WebFace12M 97.66. TinyFace rank-1 (low-resolution, surveillance-like): R100@WebFace12M 72.29, R100@MS1MV2 68.21. — [AdaFace GitHub](https://github.com/mk-minchul/AdaFace); paper [arXiv 2204.00964](https://arxiv.org/abs/2204.00964)
- WebFace260M (source of WebFace4M/12M) is distributed only to applicants who sign a licence agreement. The agreement's text was not retrieved. — [WebFace260M paper, arXiv 2204.10149](https://arxiv.org/abs/2204.10149)

**OpenCV Zoo: YuNet detector + SFace recogniser (permissive)**
- YuNet: "All files in this directory are licensed under MIT License". It detects faces of about 10×10 to 300×300 px. WIDER Face val AP is 0.834/0.824/0.708 (easy/medium/hard) in the intro, and 0.8844/0.8656/0.7503 in the eval table. The page does not reconcile the two sets. — [opencv_zoo YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)
- SFace: "All files in this directory are licensed under Apache 2.0 License". Accuracy is 0.9940 (fp32), 0.9932 (int8 quantised) and 0.9942 (block-quantised), measured with tools/eval. The dataset is not named but is presumably LFW. — [opencv_zoo SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface)
- The zoo as a whole is Apache 2.0, "individual models may have their own licences". — [opencv_zoo](https://github.com/opencv/opencv_zoo)
- **Measured here** (Apple M1 Pro, OpenCV 4.11 DNN CPU backend, mean of 50 runs after 5 warm-ups, random-noise frames, so detection cost with no faces):
  - File sizes: YuNet `face_detection_yunet_2023mar.onnx` 232,589 bytes; SFace `face_recognition_sface_2021dec.onnx` 38,696,353 bytes.
  - YuNet per frame, single thread: 16.6 ms at 640×480, 53.3 ms at 1280×720, 128.2 ms at 1920×1080.
  - YuNet per frame, default threads: 9.1 / 24.2 / 47.1 ms at the same sizes.
  - SFace embedding of a 112×112 aligned crop: 24.5 ms single thread, 10.6 ms default threads. The output is a 128-d vector.
  - A cosine 1:N search of one probe against 10,000 normalised 128-d templates took 2.7 ms in NumPy.
  - Models from [opencv_zoo YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) and [opencv_zoo SFace](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface).

**dlib**
- The dlib-models repository releases its models into the public domain (CC0). dlib_face_recognition_resnet_model_v1 was trained on about 3M faces of 7,485 identities (FaceScrub, VGG, scraped), avoiding LFW identities, and reports LFW 0.993833 (labelled "mean error" but evidently accuracy).
- **LICENCE RESTRICTION:** shape_predictor_68_face_landmarks is trained on iBUG 300-W, whose licence excludes commercial use: "the trained model therefore can't be used in a commercial product". Use the 5-point model instead. — [dlib-models](https://github.com/davisking/dlib-models)

**DeepFace (wrapper)**
- DeepFace is MIT-licensed. It wraps VGG-Face (the default), FaceNet-128/512, OpenFace, DeepFace, DeepID, ArcFace, Dlib, SFace, GhostFaceNet and Buffalo_L, and detectors including OpenCV (the default), RetinaFace, MediaPipe, YOLOv8/11/12, YuNet and CenterFace.
- **LICENCE RESTRICTION:** "License types will be inherited when you intend to utilize those models … check the license types of those models and their training datasets for production purposes." This means Buffalo_L through DeepFace is still non-commercial.
- DeepFace has optional anti-spoofing (`anti_spoofing=True`) based on FasNet from Silent-Face-Anti-Spoofing. — [DeepFace GitHub](https://github.com/serengil/deepface)

**MediaPipe face detection**
- BlazeFace short-range takes a 128×128 input and is "optimized for front-facing phone camera images at short range". It runs at 2.94 ms CPU / 7.41 ms GPU on a Pixel 6.
- The full-range and sparse full-range models take 192×192 input; sparse is about 60% smaller.
- It is detection only (boxes plus 6 keypoints), with no identity. The page states no licence. — [MediaPipe Face Detector guide](https://developers.google.com/edge/mediapipe/solutions/vision/face_detector)

**Commercial algorithm cost as a yardstick (NIST FRTE 1:1 resource table, 1,500 entries)**
- Median template generation is 689 ms per mugshot (p10 211 ms, p90 1,351 ms) on one server core.
- Median template size is 2,048 bytes (p10 512, p90 4,100). Median model/config size is 340 MB.
- Top-accuracy entries are about 1.1–2.1 s per template, with templates of 544–4,100 bytes.
- From 30 Nov 2026 NIST requires template generation under 2,000 ms on a single core of an Intel Xeon Gold 6254. — [NIST FRTE 1:1](https://pages.nist.gov/frvt/html/frvt11.html)
- Jetson: no first-party InsightFace/ArcFace benchmark was found. Community reports include an AGX Orin forum report of about 5 fps for inswapper via ONNX Runtime CUDA, with FP16 TensorRT losing accuracy, and an unverified claim of 20–25 fps face recognition on Orin Nano. — [NVIDIA forum, Orin Nano FR + anti-spoofing](https://forums.developer.nvidia.com/t/how-well-does-jetson-orin-nano-handle-facial-recognition-and-anti-spoofing/311417)

### Inferences
- The only stack that ships commercially without a licence negotiation is YuNet (MIT) + SFace (Apache 2.0), optionally with dlib (CC0) as a second opinion. Its accuracy on clean images (about 99.4% on the zoo eval) is far below current commercial engines, but probably adequate for a cooperative door check-in with a small gallery. That is untested for SFace on hard images.
- buffalo_l/antelopev2 and AdaFace are materially more accurate, especially AdaFace on low-quality images (TinyFace 72% vs much lower for older losses). For a commercial product they mean either buying an InsightFace commercial licence or carrying the unresolved licence status of the AdaFace weights and training data. Flag both to the product owner. Shipping auto-download of InsightFace packs in a commercial product would breach their licence.
- Compute is not a constraint for an office-scale deployment. A face appears in a minority of frames, and Roomlog already runs YOLO11 pose, so face work can be limited to person boxes near a door line: crop, detect, then one embedding per track at its best-quality frame. The 1:N search is negligible for galleries below 10,000.

### Gaps
- The FaceNet (facenet-pytorch) licence and the status of its VGGFace2/CASIA-WebFace training data were not researched.
- SFace's training dataset and its terms were not found on the opencv_zoo page.
- The WebFace260M, Glint360K and MS1M (MS-Celeb-1M derivative) licence texts were not retrieved. These govern most AdaFace and InsightFace weights.
- There are no verified Jetson Orin numbers for SCRFD/ArcFace/SFace, and no CoreML/ANE numbers for InsightFace on Apple Silicon. Benchmark locally with trtexec and CoreML.
- The MediaPipe model licence was not on the guide page (the model cards are on Hugging Face).

## 2. Accuracy: NIST FRTE, demographic differentials, surveillance-style degradation, face size, and how many office walkers are recognisable

### Takeaway
On cooperative images the best commercial engines are nearly perfect:
- 1:N with a 1.6M gallery: FNIR about 0.05%.
- 1:1 mugshot: FNMR about 0.2% at FMR 1e-5.

Accuracy collapses as images become non-cooperative:
- Webcam probes: best FNIR 0.55%, median about 3.8%.
- Kiosk captures: 1:1 FNMR best 3.3%, median 12.7%.
- 90° profile: best FNIR 4.6%, median about 61%.
- Native low-resolution surveillance faces: QMUL-SurvFace TPIR only 3–27%; TinyFace rank-1 about 72–76% with the best open models.

Faces need roughly 35–50+ px between the eyes (about 40+ px face width at minimum) and under about 15–30° camera tilt. A typical wide-angle webcam or ceiling IP camera reaches that only within about 1–2.5 m of the lens and only for people facing it. Most people crossing an office would not be reliably recognisable. A dedicated, eye-height door/kiosk camera would.

### Cited Findings
**NIST FRTE 1:N** (per-developer table, last updated 2026-10-05, 210 developers, FNIR at the threshold giving FPIR = 0.003, one enrolment image per person) — [NIST FRTE 1:N](https://pages.nist.gov/frvt/html/frvt1N.html)

| Gallery → probe (gallery size) | Best FNIR | Median FNIR |
|---|---|---|
| Mugshot → mugshot (1.6M) | 0.0005 (idemia_013, tsight_000, qazsmartvisionai_002) | 0.007 |
| Mugshot → mugshot (12M) | 0.0005 | 0.012 |
| **Mugshot → webcam (1.6M)** | **0.0055** (idemia_013) | **0.0384** (p75 0.127) |
| **Mugshot → 90° profile (1.6M)** | **0.0458** (tsight_000) | **0.607** (p75 0.99) |
| Visa → border (1.6M) | 0.0013 | 0.0216 |
| **Visa → kiosk (1.6M)** | **0.043** | **0.139** (p75 0.39) |
| Mugshot → mugshot, ΔT ≥ 12 years (3M) | 0.0019 (nec_010) | 0.041 |

- Medians include old and weak submissions.
- Kiosk images contain multiple faces in about 7% of cases (border images about 3%). NIST notes that thresholded use "supports use of face recognition in making mostly automated decisions", while the investigation mode (no threshold, 50 candidates) assumes "a human will be used to review the candidates". — [NIST FRTE 1:N](https://pages.nist.gov/frvt/html/frvt1N.html)
- **Gallery-size effect** (NIST release of 4 Sept 2026, reported by Biometric Update): median FNIR across algorithms with all five gallery sizes was 0.61% at 640K, 1.24% at 3M, 2.58% at 6M and 10.34% at 12M. SenseTime-012 went from about 0.06% (640K) to 0.14% (6M) to about 1.95% (12M). The leaders were Idemia for mugshot→mugshot and mugshot→webcam, NEC for border and visa→kiosk, Paravision for visa→border and Fujitsu for mugshot→profile. — [Biometric Update, Sept 2026](https://www.biometricupdate.com/202609/new-nist-frte-1n-results-illustrate-facial-recognition-accuracys-multidimensionality)
- At the time of download the NIST pages carried a banner saying FRTE/FATE evaluations were suspended during a federal government shutdown, and that 1:N reopens 30 Nov 2026 with "new datasets covering a wider range of cameras, image quality variations, and longer-term aging". — [NIST FRTE 1:N](https://pages.nist.gov/frvt/html/frvt1N.html)

**NIST FRTE 1:1** (per-developer table, last updated 2026-11-06, 457 developers, FNMR) — [NIST FRTE 1:1](https://pages.nist.gov/frvt/html/frvt11.html)

| Gallery → probe (FMR) | Best FNMR | Median FNMR |
|---|---|---|
| Mugshot → mugshot (FMR 1e-5) | 0.0020 | 0.0043 |
| Visa → border (FMR 1e-6) | 0.0014 | 0.0075 |
| Visa → border, yaw ≥ 45° (FMR 1e-6) | 0.0027 | 0.036 |
| Border → border (FMR 1e-6) | 0.0028 | 0.042 |
| **Border → kiosk, labelled "Unconstrained, Non-Coop" (FMR 1e-5)** | **0.0334** (tsight-000) | **0.127** |

**Demographic differentials**
- NIST's FRTE 1:1 demographic table (669 algorithms) gives the ratio of the worst demographic group's FMR to the geometric mean at a fixed threshold. The median ratio is 24.9×, ranging from 2.6× to 325.6×.
- Even the top entry (tsight_000) has FMR 0.00012 for E. European men aged 20–35 but 0.0251 for W. African women aged 65–99, a ratio of 28.8 to the geomean. — [NIST FRTE 1:1, demographic summary](https://pages.nist.gov/frvt/html/frvt11.html)
- NISTIR 8280: false-positive differentials are much larger than false-negative ones, often 10× to beyond 100× across demographics. One-to-one false positives are highest for West and East African and East Asian people and lowest for East Europeans, and elevated for the elderly and children. The most accurate algorithms show smaller differentials, and some Asian-developed algorithms had low FP on East Asian faces. — [NISTIR 8280](https://nvlpubs.nist.gov/nistpubs/ir/2019/NIST.IR.8280.pdf); [NIST news](https://www.nist.gov/node/1603646)
- Open-source example: InsightFace's own per-group "MR" scores for buffalo_l are Caucasian 94.70, South Asian 93.16, African 90.29 and East Asian 74.96. For buffalo_s they are Caucasian 80.45 and East Asian 51.03. — [InsightFace model zoo](https://github.com/deepinsight/insightface/blob/master/python-package/docs/model_zoo.md)

**Video and surveillance conditions**
- NIST FIVE (NISTIR 8173, 2017) ran 36 algorithms from 16 suppliers on 109 hours of video, with galleries capped at 48,000 "because the lower face quality in video undermines recognition accuracy".
- Identification rates for the better algorithms ranged from about 60% to over 99% depending on video quality and scenario. Faces were "small, or unevenly lit, or not forward-facing". Some were never captured because people were looking at smartphones, wearing hats or looking away.
- NIST advises videography experts for camera positioning, small galleries, good still enrolment photos and high thresholds. — [NIST news on FIVE](https://www.nist.gov/news-events/news/2017/04/identifying-faces-video-images-major-challenge-nist-report-shows); [NISTIR 8173](https://nvlpubs.nist.gov/nistpubs/ir/2017/NIST.IR.8173.pdf)
- QMUL-SurvFace has 463,507 native low-resolution faces of 15,573 identities from real surveillance video. In open-set identification the best baseline (CentreFace) reaches TPIR 27.3% at FPIR 30%, 13.8% at FPIR 10% and 3.1% at FPIR 1%. — [QMUL-SurvFace benchmark](https://qmul-survface.github.io/benchmark.html); [arXiv 1804.09691](https://arxiv.org/abs/1804.09691)
- TinyFace faces are 6–32 px high, about 20 px on average. — [Recognizability Embedding Enhancement, arXiv 2304.10066](https://arxiv.org/pdf/2304.10066)
- On TinyFace, AdaFace R100 reaches rank-1 68–72%. — [AdaFace GitHub](https://github.com/mk-minchul/AdaFace)
- Per search summaries (papers not opened), 2025–2026 papers report about 73–76% rank-1 on TinyFace; for example FaceMoE reports 73.1%. — [FaceMoE, arXiv 2606.32040](https://arxiv.org/pdf/2606.32040)
- Resolution:
  - ArcFace goes from 99.82% on LFW at 112×112 to 92.30% at 16×16 (bilinear upsampled). — [CRRCD, arXiv 2409.02555](https://arxiv.org/pdf/2409.02555)
  - ArcFace-R50 verification "drops significantly" below about 50×50 px, and to about 55% (chance) at 5×5. — [Knoche et al., arXiv 2107.03769](https://arxiv.org/abs/2107.03769)
- Masks:
  - Pre-pandemic algorithms: masked probes raised even the top algorithms' failure rate to about 5%, and many otherwise competent algorithms failed 20–50% of the time. — [NIST news Dec 2020](https://www.nist.gov/news-events/news/2020/12/face-recognition-software-shows-improvement-recognizing-masked-faces); [NISTIR 8311](https://nvlpubs.nist.gov/nistpubs/ir/2020/NIST.IR.8311.pdf)
  - Post-pandemic algorithms still all have higher FNMR with masked probes, and when both images are masked, FMR rises 10–100×. — [NISTIR 8331](https://nvlpubs.nist.gov/nistpubs/ir/2020/NIST.IR.8331.pdf); [NIST FRTE Face Mask Effects](https://pages.nist.gov/frvt/html/frvt_facemask.html)

**Face size and camera placement guidance**
- IEC 62676-4:2014, via Axis: "identification" is 250 px/m, about 40 px across a 16 cm-wide face; "recognition" is 125 px/m (20 px/face). Axis advises a higher density as a margin for poor light and non-frontal faces, and notes these levels are defined for human operators. The 2025 edition renames the levels and keeps densities of 125/250/500/1500 px/m for high-density tasks. — [Axis whitepaper, IEC 62676-4:2014](https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2014); [Axis whitepaper, IEC 62676-4:2025](https://whitepapers.axis.com/en/pixel-density-based-on-iec-62676-4-2025)
- ISO/IEC 19794-5 token images need an eye distance of at least 60 px. This is a format rule, not an accuracy cut-off. — [BioLab FVC-onGoing, ISO compliance](https://biolab.csr.unibo.it/FVCOnGoing/UI/Form/BenchmarkAreas/BenchmarkAreaFICV.aspx)
- IDEMIA (vendor slide) found "no strong link between inter-eye distance and accuracy above 45 pixels" on document images. — [IDEMIA, EAB 2021](https://eab.org/files/events/2021-11-16-18_Face_Image_Quality/20211117_10_Stephane_Gentric_IDEMIA.pdf)
- Vendor installation guidance:
  - ACTi recommends at least 50 px between the eyes (35 px minimum) and tilt under 15°. — [ACTi MGB-102/103 guide](https://manualmachine.com/acti/mgb102/6894666-installation-guide)
  - Avigilon allows up to 30° tilt ("shallower angles will produce better results") and says mounting at 2.8 m or lower gives a good angle on faces. — [Avigilon camera guidelines](https://docs.avigilon.com/bundle/designing-site-for-analytics/page/face-recognition/camera-placement.htm)
  - Milesight recommends 3 m height with 15–20° tilt. — [Milesight FR install guide](https://support.milesight.com/support/solutions/articles/69000880460-milesight-installation-guide-for-face-recognition-fall-detection-and-violence-detection)
  - Amazon Rekognition recommends faces of at least 50×50 px. — [AWS Rekognition camera recommendations](https://docs.aws.amazon.com/rekognition/latest/dg/recommendations-camera-image-video.html)

### Inferences
- **Geometry check** (my calculation: horizontal px/m = image width ÷ (2·d·tan(HFOV/2)); inter-eye distance taken as about 6.3 cm, face width 16 cm):

  | Camera and distance | px/m | Inter-eye | Face width |
  |---|---|---|---|
  | 1080p, 90° HFOV (typical wide office webcam or dome), 3 m | ≈320 | ≈20 px | ≈51 px |
  | Same camera, 5 m | ≈192 | ≈12 px | ≈31 px |
  | 4K, 90° HFOV, 5 m | ≈384 | ≈24 px | ≈61 px |
  | 1080p, 50° HFOV door camera, 2.5 m | ≈820 | ≈52 px | — |

  Reaching ACTi's 35–50 px inter-eye distance with the wide 1080p camera means standing within about 1.2–1.7 m. A 50° lens at 2.5 m meets the ≥50 px guidance.
- So most people walking through an office on Roomlog's existing room cameras would appear at TinyFace/SurvFace-like resolution (12–25 px inter-eye), often off-axis, from above, looking at phones. The relevant benchmark numbers there are rank-1 of about 70% closed-set (TinyFace) and single-digit to 27% open-set TPIR (SurvFace), not the 99%+ seen on LFW.
- A realistic estimate is that only people walking towards a suitably placed camera within about 2 m, unmasked and roughly frontal (yaw under about 30–45°), are reliably recognisable. In an ordinary room view that is likely a minority of passes. This is an estimate, not a measured figure.
- The design implication is a **chokepoint**: a dedicated camera at the door or kiosk, at or near eye height (≤2.8 m, tilt ≤15°), with a narrow FOV and good frontal light. It turns the problem into NIST "kiosk/webcam" conditions (best 1:1 FNMR about 3% at FMR 1e-5 for non-cooperative kiosk; well under 1% when people briefly look at the device).
- Demographic differentials are mostly in false matches. For attendance, a false match records the wrong person as present, which is the error with legal and HR consequences. That argues for strict thresholds (FMR ≤ 1e-5 per comparison), human confirmation of unusual events, and testing on the customer's own staff mix.
- Masks, hats and hoods are common in offices at times. Expect the "no decision" rate to rise and route those cases to the fallback (badge or app), not to a lower threshold.

### Gaps
- No empirical study was found of the fraction of office or indoor passers-by recognisable from standard ceiling or webcam positions. The estimate above is geometric.
- The NIST FIVE PDF (over 10 MB) could not be loaded, so its face-size (inter-eye) and camera-height findings are not quoted.
- The 2025–2026 TinyFace state of the art is unsettled across protocols. The FaceMoE and NAM figures come from search summaries.
- There are no published accuracy numbers for SFace, YuNet or buffalo_l on TinyFace, SurvFace, SCface or IJB-S; SCface was not researched.
- The NIST 1:N demographic table (GINI/MXOG columns) was not analysed.

## 3. Liveness / presentation attack detection (ISO/IEC 30107-3, iBeta): check-in kiosks vs passive cameras

### Takeaway
ISO/IEC 30107-3 defines how to test and report presentation attack detection (PAD). It defines no "levels". iBeta Level 1 covers about 8 hours per attack, mainly prints and replays; Level 2 covers about 24 hours per attack with 3D masks. Both are lab conformance letters, not certifications.

NIST's 2023 evaluation of 82 passive, software-only PAD algorithms found **none detected all attack types**. Open RGB anti-spoofing (MiniFASNet) is light (about 0.4M parameters, about 20 ms on a phone), but its authors warn it is not robust across cameras.

For a door kiosk where a person actively checks in, PAD (dual RGB+IR or depth, or an iBeta-tested SDK) is necessary, because otherwise anyone can clock a colleague in with a phone photo. For passive room cameras, PAD is largely moot, because the attack model there is evasion rather than spoofing.

### Cited Findings
- The FIDO Alliance biometric requirements use ISO/IEC 30107-3 as the PAD testing and reporting standard. — [FIDO Biometrics Requirements v4.1 (2025-01-06)](https://fidoalliance.org/specs/biometric/requirements/Biometrics-Requirements-v4.1-fd-20250106.html)
- ISO/IEC 30107-3 itself defines no Level 1 or Level 2 tiers; these come from the test lab (iBeta). — [HyperVerge explainer (vendor blog)](https://hyperverge.co/?p=1286446)
- An iBeta Level 1 confirmation letter (IDEMIA, Dec 2019) limits "the test time for each PAD test per subject" to 8 hours. — [IDEMIA Level 1 letter](https://www.idemia.com/wp-content/uploads/2021/02/191210-idemia-labs-pad-level-1-confirmation-letter.pdf)
- An iBeta Level 2 letter (IDEMIA, Dec 2019) describes 150 attempts per species across five species. — [IDEMIA Level 2 letter](https://www.idemia.com/wp-content/uploads/2021/02/191226-idemia-labs-pad-level-2-confirmation-letter.pdf)
- 1Kosmos's Level 2 datasheet gives a maximum of 24 hours per PAD. — [1Kosmos datasheet (vendor)](https://www.1kosmos.com/insight/datasheet/1kosmos-datasheet-presentation-attack-detection-level-2.pdf)
- FaceTec (vendor) describes Level 1 as basic 2D attacks (photos, video replays) and Level 2 as commercially available 3D masks and dolls. — [FaceTec 3rd-party testing report (vendor)](https://www.facetec.com/FaceTec_3rd_Party_Testing_Report.pdf)
- Exact iBeta pass criteria (APCER/BPCER limits) conflict across secondary sources. One says Level 1 needs 0% APCER per species and BPCER ≤5%; another quotes 15%. Neither was verified against iBeta. — [iBeta certification guide (unofficial)](https://nivratti.github.io/ekyc-encyclopedia/02-biometrics-face/ibeta-certification). iBeta's own page does not publish level definitions. — [iBeta PAD testing](https://www.ibeta.com/biometric-spoofing-pad-testing/)
- NIST FATE PAD (NISTIR 8491, Sept 2023) tested 82 passive, software-only PAD algorithms on 2D imagery. Some algorithms caught some attack types, but none caught all of them, and fusing algorithms helped. — [NISTIR 8491](https://nvlpubs.nist.gov/nistpubs/ir/2023/NIST.IR.8491.pdf); [NIST FATE PAD page](https://pages.nist.gov/frvt/html/frvt_pad.html). The NIST FRTE page currently notes that "Except PAD, all FRTE tracks are open". — [NIST FRTE 1:1](https://pages.nist.gov/frvt/html/frvt11.html)
- Silent-Face-Anti-Spoofing (Minivision) is Apache-2.0 and uses MiniFASNetV1/V2 (about 0.41–0.44M parameters, 80×80 input, about 0.08 GFLOPs).
  - Vendor-reported results: the open model reaches TPR 97.8% at FPR 1e-5 in about 20 ms; a non-open "high-accuracy" model reaches TPR 99.7%.
  - It needs the full face visible with rotation under 30°, and the authors say RGB silent liveness has limited robustness across camera models and scenarios. — [Silent-Face-Anti-Spoofing](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing)
- InsightFace 2.0 adds an optional RGB liveness addon. Its licence status is the same as the models (non-commercial unless licensed). — [InsightFace README](https://github.com/deepinsight/insightface)
- Hikvision MinMoe terminals (vendor) use a visible-light lens plus an infrared lens, granting access only when both detect the same person, and claim to work in low or zero light. — [Hikvision MinMoe brochure](https://www.Hikvision.com/content/dam/hikvision/en/brochures-download/product-brochures/Brochure---MinMoe-Face-Recognition-Terminals.pdf)
- ZKTeco says its visible-light face recognition does liveness "by learning how to differentiate lighting, texture and resolution" (trade press repeating the vendor), as recorded in the earlier roadmap notes. — [Security SA](https://securitysa.com/9434a)
- Paravision (vendor) reports leading DHS liveness/PAD evaluations (Liveness 2.0, March 2025). — [Biometric Update, Paravision Liveness 2.0](https://www.biometricupdate.com/202503/paravision-builds-on-rivtd-success-with-liveness-2-0-release)

### Inferences
- **Kiosk check-in** (person stands and looks at a tablet or terminal): it is cheap to spoof with a phone photo, so it needs PAD. In order of preference:
  1. Use hardware with IR or depth (a terminal, or an RGB+IR USB camera) plus a passive RGB model.
  2. Use a licensed SDK with an iBeta Level 1/2 letter.
  3. With open RGB-only PAD (MiniFASNet), state plainly that it stops casual photo and screen replays but is not certified.
- A buddy-punching deterrent can also come from Roomlog itself. The pose tracker can confirm that a person body actually crossed the door line within a few seconds of the check-in, and a phone held up to the camera with no body behind it is a pose-level anomaly. This is untested.
- **Passive room cameras:** the threat is mostly evasion (hood, looking down), not impersonation. PAD adds little. The honest product behaviour is "unrecognised → stays anonymous". Liveness should not be marketed for passive mode.
- Present iBeta letters as lab conformance for a specific product version and capture device, not a certification, and do not claim them for an open-source model.

### Gaps
- No primary iBeta document with Level 1/2 pass criteria (APCER/BPCER/IAPMR) and artifact cost limits was found. The Biometric Update article on iBeta testing levels (June 2025) was not opened. — [Biometric Update, June 2025](https://www.biometricupdate.com/202506/ibetas-biometric-presentation-attack-detection-testing-levels-up)
- There are no independent results for Silent-Face or the InsightFace RGB liveness addon on standard PAD datasets (OULU-NPU, SiW, CelebA-Spoof).
- NISTIR 8491's per-attack-type numbers were not extracted.

## 4. System design: consented enrolment, templates, deletion, thresholds, gallery size, unknowns, match logs, human review

### Takeaway
The defensible design is:
- Opt-in, per-person enrolment with a non-biometric alternative of equal convenience.
- Templates only, encrypted on the local machine, with no face images kept, an automatic deletion schedule, and one-click "forget".
- Matching only at a cooperative door or kiosk point, with a strict threshold (per-comparison FMR about 1e-5 or lower), quality gating and multi-frame agreement.
- Everyone not enrolled, or not matched, stays an anonymous track and no template is computed or kept for them.
- A match log with scores, and human review of disputed or edited attendance.

Regulators have already ordered face and fingerprint attendance systems stopped where badges or fobs would do (ICO v Serco 2024; Italian Garante fines). The EU AI Act treats 1:1 verification differently from remote 1:N identification.

### Cited Findings
**Thresholds and gallery size**
- NIST sets 1:N thresholds per algorithm and per dataset to hold FPIR at 0.003. Thresholded operation supports "mostly automated decisions"; un-thresholded candidate lists assume human review of every search. — [NIST FRTE 1:N](https://pages.nist.gov/frvt/html/frvt1N.html)
- False negatives rise with gallery size (median FNIR 0.61% at 640K → 10.34% at 12M at fixed FPIR). — [Biometric Update, Sept 2026](https://www.biometricupdate.com/202609/new-nist-frte-1n-results-illustrate-facial-recognition-accuracys-multidimensionality)
- NIST FIVE recommends limiting galleries to the people necessary (for example, access control), using good still photos as gallery images, setting high thresholds, and using trained examiners to confirm matches. — [NIST news on FIVE](https://www.nist.gov/news-events/news/2017/04/identifying-faces-video-images-major-challenge-nist-report-shows)
- Commercial templates are small: median 2,048 bytes, top entries 544–4,100 bytes. — [NIST FRTE 1:1 resources](https://pages.nist.gov/frvt/html/frvt11.html). SFace produces a 128-d float vector, 512 bytes (measured here).

**Enrolment, storage and deletion as implemented by vendors**
- Rhombus (from a search snippet; the help article returned HTTP 403 when fetched):
  - Each person can have up to five "matchmaker" photos, one uploaded and the rest captured by Rhombus cameras.
  - Rhombus stores thumbnails of faces each camera identifies so they can be searched.
  - There is an "Unmatched Face Event" type. — [Rhombus, Managing Facial Recognition](https://support.rhombussystems.com/hc/en-us/articles/32668973468685-Managing-Facial-Recognition)
- Rhombus says facial recognition can be enabled or disabled per camera. A "forget" function deletes all face images and identifiers of a person. It advises that "it's usually a best practice to not deploy facial recognition in Illinois due to BIPA". — [Rhombus blog, CCPA and BIPA](https://www.rhombus.com/blog/staying-in-compliance-with-ccpa-and-bipa-for-video-security)
- Verkada "Person of Interest Only" face search (blog dated 20 May 2026):
  - Matching runs on the camera against a downloaded list of enrolled persons of interest.
  - For non-matches, "the facial data used for comparison is not stored" and "all other detections are immediately discarded".
  - The face vector of each enrolled person is stored in the cloud.
  - Sensitive capabilities are "opt-in" for organisation admins. — [Verkada blog, POI-only face search](https://www.verkada.com/blog/a-closer-look-at-person-of-interest-only-face-search/); [Verkada, responsible FR](https://www.verkada.com/blog/how-verkada-helps-organizations-responsibly-use-facial-recognition/)
- Avigilon (Motorola) has "Identity Retention" settings that delete face-match events and appearance-search metadata before the video itself. This comes from a search summary of the Motorola document, which was not opened. — [Motorola Solutions FR document](https://www.motorolasolutions.com/content/dam/msi/docs/Facial_Recognition_ENG.pdf)

**Regional rules that change the design** (details and more citations in `legal_limits.md`)
- **UK (ICO, Feb 2024):** the ICO ordered Serco Leisure and seven trusts to stop face and fingerprint attendance for more than 2,000 staff at 38 sites and to destroy the data within three months. They had not shown necessity or proportionality when "less intrusive means, such as identity cards or fobs" were available, and did not proactively offer staff an alternative. — [ICO news](https://ico.org.uk/about-the-ico/media-centre/news-and-blogs/2024/02/ico-orders-serco-leisure-to-stop-using-facial-recognition-technology/); [ICO enforcement notice](https://ico.org.uk/action-weve-taken/enforcement/serco-leisure-operating-limited-and-relevant-associated-trusts)
- **ICO biometric guidance:** biometric recognition systems process special-category data because their purpose is unique identification. Gait is listed as a behavioural biometric. — [ICO biometric recognition guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/guidance-on-biometric-data/biometric-recognition)
- **EU AI Act Annex III:**
  - Point 1(a) makes "remote biometric identification systems" high-risk, but "shall not include AI systems intended to be used for biometric verification the sole purpose of which is to confirm that a specific natural person is the person he or she claims to be".
  - Point 4(b) makes high-risk any system intended "to monitor and evaluate the performance and behaviour of persons" in work relationships. — [AI Act Service Desk, Annex III](https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3)
  - Commission guidance treats systems where enrolled people actively present themselves for access as verification. — [AI Act Service Desk, Recital 17](https://ai-act-service-desk.ec.europa.eu/en/ai-act/recital-17)
- **Italy:** the Garante fined €120,000 and banned an "X-Face 380" face attendance system (June 2024), and issued further fines through Feb 2026. Its line is that biometric attendance has no legal basis and that consent cannot cure this. — [Enforcement Tracker ETid-2380](https://www.enforcementtracker.com/ETid-2380); [regulations.ai, Depac 2026](https://regulations.ai/enforcement/enf-italy-depacsocietacoop-20260226) (from `legal_limits.md`)
- **Illinois BIPA (SB 2979, signed 2 Aug 2024):** repeated collection from the same person by the same method is one violation. The written release may be an electronic signature. A written release before capture is still required. — [Seyfarth](https://seyfarth.com/news-insights/bipa-legislative-update-governor-pritzker-signs-amendment-limiting-damages-to-a-single-recovery-1.html)
  - The Seventh Circuit held on 1 Apr 2026 that the amendment applies retroactively. — [Sidley](https://datamatters.sidley.com/2026/04/08/seventh-circuit-limits-potential-damages-under-bipa-holds-2024-amendment-applies-retroactively/) (from `legal_limits.md`)
- **Verkada's availability page** lists Face Detection, Gender Appearance and Person of Interest Notifications as unavailable in Illinois and Portland, OR. — [Verkada availability](https://verkada.com/cameras-availability)
  - A 2023 report also listed Texas and Baltimore, which the current page does not. — [Biometric Update, Jan 2023](https://www.biometricupdate.com/202301/face-biometrics-dropped-by-verkada-in-4-us-locales-as-data-protection-gains-momentum)
- **Colorado HB24-1130** (from 1 July 2025) covers employee biometrics. Consent may be a condition of employment only for listed purposes such as secure access and timekeeping. — [Paul Hastings](https://www.paulhastings.com/insights/ph-privacy/colorado-imposes-new-privacy-requirements-on-organizations-collecting-biometric-identifiers-and-data) (from `legal_limits.md`)

### Inferences
**Recommended Roomlog design if face check-in is built at all** (an off-by-default, separately installed module):
1. **Enrolment:** opt-in per person through a consent screen that records version, time and an electronic signature (BIPA/Colorado). Show the person what is stored, its retention and the alternative. Capture 3–5 frontal images at the kiosk camera (same device as matching, which reduces the cross-camera gap). Compute templates and discard the images. Never enrol from scraped or HR photos without fresh consent.
2. **Alternative of equal standing:** a badge or QR code, a phone app tap or a manual PIN gives the same attendance record. Refusing face enrolment must have no consequences, as the ICO Serco notice requires in practice. In Italy, face attendance should not be offered at all.
3. **Storage:**
   - Store templates only, in a separate encrypted store (for example an OS keychain-protected key plus AES-GCM on disk), with no face crops in logs.
   - Keep the template store separate from the activity database, linked by a random person ID, so deleting the template store leaves anonymous logs.
   - Delete automatically after N days of inactivity or at contract end, and support a one-click "forget" that deletes the template and re-anonymises past named events.
4. **Matching:**
   - Only at the door or kiosk zone, and only for tracks that cross the door line.
   - A quality gate: inter-eye distance ≥ about 40–50 px, yaw ≤ about 30°, blur score, and one face per crop.
   - Take the best frame or frames per track, require agreement in at least 2 of 3 frames, and use a strict threshold.
   - For 1:N with N enrolled people, FPIR ≈ N × FMR for small values (standard approximation). With 200 staff at a per-comparison FMR of 1e-5, FPIR is about 0.2% per non-enrolled visitor search. Calibrate the threshold so FPIR stays ≤0.1% for the site's gallery size, and re-check when the gallery grows.
5. **Unknowns and visitors:** no template is computed for, or kept from, unmatched faces. If a template had to be computed to search, discard it in memory, as in Verkada's POI-only design. Visitors stay anonymous tracks, and their visit is logged by the visitor system, not by face.
6. **Match log and review:** log the event, track ID, person ID, score, threshold, quality metrics and model version, but no image. Let employees see their own records. Route low-margin matches, corrections and any disciplinary use of attendance to human review, which the AI Act Annex III 4(b) context and NIST FIVE both point towards.
7. **"Named at the door, anonymous inside":** identity attaches to a ByteTrack ID at the door crossing and expires when the track ends. Room activity (posture, phone, computer) is not named unless the customer explicitly enables named activity logs, which is a separate, higher-risk feature (Annex III 4(b), behaviour monitoring).
8. **Region switch:** a deployment region setting disables face check-in in Illinois by default (or requires a BIPA policy and release flow before it can be enabled), and shows warnings for the EU and UK (DPIA, works council or union consultation, alternative required) and Italy (do not use).

### Gaps
- ISO/IEC 24745 (biometric template protection) and cancellable or homomorphic template schemes were not researched.
- Template inversion risk (reconstructing faces from ArcFace/SFace embeddings) was not researched. This matters for whether templates are treated as images.
- No published accounts were found of attendance-specific threshold settings or measured false-attendance rates at office deployments.
- Rhombus retention defaults for unmatched faces were not available (help article returned 403).

## 5. Identity without faces: re-ID, badges/QR/NFC/BLE/phone fused with door crossings, gait, and "named at the door, anonymous inside"

### Takeaway
Appearance re-ID is accurate only within a day, because clothes change across days.
- OSNet (2.2M parameters) reaches 94% rank-1 on Market-1501, but 75% on MSMT17 and 61–70% across domains.
- Cloth-changing benchmarks drop to about 35–69% rank-1 (LTCC/PRCC).

So re-ID can stitch tracks across cameras inside one session. It cannot attach a name across days without an anchor event.

Gait is explicitly a behavioural biometric in UK ICO guidance (special-category when used to identify), and it loses over 40% accuracy from lab to wild, so it is neither a privacy loophole nor reliable. Attribute and clothing tracking (Veritone Track) is described as avoiding biometric laws, but civil-liberties groups call it equivalent to face recognition.

The lowest-risk route to named attendance is to fuse an existing credential event (badge or fob swipe, QR or NFC tap, phone app or Wi-Fi check-in, BLE) with Roomlog's anonymous door-crossing track at the same door and time. The name then rides that track inside the room, with no biometric computed.

### Cited Findings
**Person re-identification**
- OSNet (ICCV 2019) is "extremely lightweight" and was state of the art on six re-ID datasets at publication. — [arXiv 1905.00953](https://arxiv.org/abs/1905.00953)
- torchreid model zoo, same-domain Rank-1 (mAP):

  | Model | Params | Market-1501 | MSMT17 |
  |---|---|---|---|
  | osnet_x1_0 | 2.2M, 0.98 GFLOPs | 94.2 (82.6) | 74.9 (43.8) |
  | osnet_x0_25 | 0.2M | 91.2 (75.0) | 61.4 (29.5) |

  Cross-domain, osnet_ain_x1_0 trained on MSMT17 scores 70.1 (43.3) on Market-1501. Market→Duke gives only 52.4 / 30.5. The weights are on Google Drive and Hugging Face with no stated terms. — [torchreid MODEL_ZOO](https://kaiyangzhou.github.io/deep-person-reid/MODEL_ZOO); [deep-person-reid repo](https://github.com/KaiyangZhou/deep-person-reid)
- CLIP-ReID's repository is MIT-licensed. It reports 86.7 mAP / 91.1 R1 on MSMT17 with re-ranking (ViT-CLIP-ReID-SIE-OLP). — [CLIP-ReID GitHub](https://github.com/Syliz517/CLIP-ReID)
- InsightFace 2.1 PersonAnalysis adds body ReID (same non-commercial model terms). — [InsightFace README](https://github.com/deepinsight/insightface)
- Cloth-changing re-ID:
  - On PRCC (cloth-changing), the "Try Harder" method reports 68.9% Rank-1 against 65.3% for IFD. On LTCC, CAL scores 39.5% and TransReID 34.4% Rank-1. — [arXiv 2507.11119](https://arxiv.org/html/2507.11119v1)
  - IFD reports 64.3% on LTCC's cloth-change mode. That is unusually high next to other LTCC numbers and may be a different protocol. — [arXiv 2501.05851](https://arxiv.org/pdf/2501.05851)

**Attribute or clothing tracking and the law**
- Veritone Track finds and follows people by body size, gender, hair, clothing and accessories, without facial recognition. MIT Technology Review reports it "isn't subject to laws restricting use of facial recognition", because biometric laws usually cover immutable traits, while body size "blurs that line".
- ACLU's Nathan Wessler says tracking someone by consistent clothing is "pretty equivalent to face recognition", and Jay Stanley calls it "a potentially authoritarian technology". — [MIT Technology Review, 12 May 2025](https://www.technologyreview.com/2025/05/12/1116295/how-a-new-type-of-ai-is-helping-police-skirt-facial-recognition-bans/)
- Cisco Meraki offers cross-camera person-of-interest tracking "without using facial recognition", from full-body characteristics. — [Cisco Meraki cross-camera tracking guide](https://www.cisco.com/c/dam/en_us/solutions/security/physical-security/cisco_meraki_smart_cameras_cross_camera_tracking_aag.pdf)
- CyberLink FaceMe offers Person ReID without facial enrolment. — [CyberLink FaceMe Security](https://www.cyberlink.com/faceme/solution/security/features)

**Gait**
- The ICO lists gait among behavioural biometrics, and recognition use is special-category data. — [ICO biometric recognition guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/guidance-on-biometric-data/biometric-recognition)
- Gait can be captured from further away than faces, and can reveal gender and health conditions. — [Deep gait recognition survey, arXiv 2206.13732](https://arxiv.org/pdf/2206.13732)
- OpenGait (TPAMI) finds representative gait models degrade by more than 40% from lab to in-the-wild evaluation. DeepGaitV2 improved GREW rank-1 by about 30 points over earlier methods. — [OpenGait benchmark study, arXiv 2405.09138](https://arxiv.org/html/2405.09138v1)
- A search summary lists GaitBase at about 60.1% rank-1 on GREW; the source table was not verified. — [GREW paper, arXiv 2205.02692](https://arxiv.org/pdf/2205.02692)
- Roomlog-relevant note: earlier legal research concluded that pose/skeleton features are "behavioural characteristics" and probably "biometric data" under AI Act Art. 3(34), though not GDPR Art. 9 unless used for unique identification. — `research_notes/AI office monitoring feature roadmap/legal_limits.md`

**Credential and phone check-in fused with door events** (market detail in `attendance_checkin_integrations.md`)
- Verkada Guest (from 8 Oct 2026) lets employees check in by scanning their existing badge at a designated door reader. — [Verkada blog](https://www.verkada.com/uk/blog/introducing-employee-check-in-for-verkada-guest/)
- Envoy auto-checks employees in when they join workplace Wi-Fi (Meraki, Aruba). — [Envoy blog](https://envoy.com/workplace-compliance-security-safety/envoy-most-loved-integrations)
- Microsoft Teams/Places Wi-Fi check-in has been rolling out since June 2026. — [Help Net Security](https://www.helpnetsecurity.com/2026/06/15/microsoft-teams-workplace-wi-fi-check-in/)
- Kisi exposes webhooks. — [Kisi feature matrix](https://docs.kisi.io/references/plans_and_features/feature_matrix)
- BLE attendance:
  - A smartphone BLE classroom study found detection fails when the phone is in a pocket or the room is crowded, because the body blocks the signal, and that beacon signals leaking outside the room cause false positives. — [SNU BLE attendance paper](https://mmlab.snu.ac.kr/html/publications/docs/attendance_mckwak.pdf)
  - Smartwatch BLE fingerprinting reached 85.9% (3 rooms) and 92.1% (5 rooms) room-level accuracy, with errors at room transitions. — [Sensors/PMC 11014119](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11014119/)

### Inferences
- **Recommended no-biometric named mode ("named at the door, anonymous inside"):**
  - A badge, fob, QR or NFC tap (or an app or Wi-Fi check-in) produces a named event at a door with a timestamp.
  - Roomlog's door-line crossing produces an anonymous track ID entering within ±N seconds.
  - Join on (door, time window, exactly one candidate track). When there are 0 or ≥2 candidate tracks (tailgating or groups), leave the event as "named arrival, no track" and flag a tailgate if the count of bodies is greater than the count of credentials.
  - The name lives on the track until it ends or leaves through a door. Exit pairing gives check-out and "time actually present", which answers "coffee badging".
  - No face or body template is ever computed, so in the US this stays out of BIPA/CUBI "face geometry" scope.
  - A fair caveat: in the EU, linking a name to a track still makes all of that person's tracked activity personal data, so the Annex III 4(b) and DPIA issues remain if named activity is shown to the employer.
- Short-term appearance re-ID (OSNet x0_25 to x1_0, 0.2–2.2M parameters) is useful within a session to repair ByteTrack ID switches or carry a door-assigned name across two cameras in the same office. Keep the embedding in memory only and drop it at session end. Do not use it to recognise people across days (clothes change), and do not market it as "no biometrics", given the ACLU/MIT TR framing and the ICO view that body and behaviour features identify people.
- Gait should not be built. It is a recognised biometric, it is unreliable in the wild, and it would quietly turn Roomlog's anonymous pose stream into identification.
- BLE alone is too leaky for per-room attendance (pockets, wall leakage). It works as one vote alongside a door crossing (the phone app sees a beacon, and Roomlog sees a crossing at the same time).

### Gaps
- The licence text of torchreid/deep-person-reid (believed MIT) and the terms of its weights were not verified. The status of the Market-1501, DukeMTMC (reportedly withdrawn) and MSMT17 datasets for commercial use was not researched.
- No study was found of door-event plus camera-track fusion accuracy (badge-to-track association error rates, tailgating detection rates).
- UWB and NFC phone check-in accuracy were not researched.
- Whether short-term in-memory re-ID embeddings count as "biometric data" under GDPR or BIPA has no regulator statement in the sources found.

## 6. How commercial products do it, and what buyers expect

### Takeaway
Buyers know two models.
- **Face terminals at the door** (ZKTeco, Hikvision, Dahua). These are cheap, offline, 1:N for up to about 10,000 faces, quote FAR/FRR, use dual RGB+IR liveness, and feed attendance and payroll software.
- **Cloud camera platforms** (Verkada, Rhombus, Avigilon, Spot AI). These offer face search or alerts as an opt-in feature with per-camera toggles, POI-only modes, "forget person" deletion, and geo-fencing that switches face features off in Illinois and Portland.

Top engines (Paravision, Idemia, NEC, TrueSight) compete on NIST rankings and PAD tests. Clearview is the cautionary tale: €30.5M Dutch fine, a BIPA settlement, and a Dutch warning that using it is illegal.

### Cited Findings
- **ZKTeco SpeedFace V5L** (vendor claims): 10,000 face templates for 1:N, FAR ≤0.01%, FRR ≤0.02% for visible-light face, 10,000 users, a 200,000-record log and 30–170 cm recognition distance. Masks increase FAR. — [ZKTeco SpeedFace-V5L](https://www.zkteco.com/en/SpeedFaceSeries/SpeedFace-V5L-Series). The V4L Pro holds 6,000 templates. — [ZKTeco V4L Pro](https://www.zkteco.com/en/SpeedFaceSeries/SpeedFace-V4L-Pro-series)
- **Hikvision MinMoe** (vendor): 0.2 s recognition, "accuracy rate of over 99%" (conditions not stated), and dual visible-plus-IR lenses. — [Hikvision SG face terminals](https://www.hikvision.com/sg/products/Access-Control-Products/Face-Recognition-Terminals/); [MinMoe brochure](https://www.Hikvision.com/content/dam/hikvision/en/brochures-download/product-brochures/Brochure---MinMoe-Face-Recognition-Terminals.pdf). The DS-K1T321 holds 500 faces. — [K1T321 flyer](https://www.hikvision.com/content/dam/hikvision/en/brochures-download/product-brochures/Flyer--MinMoe-K1T321-Series.pdf)
- **Verkada:** described above. POI-only on-camera matching discards non-matches; features are opt-in; face detection, gender appearance and POI alerts are unavailable in Illinois and Portland, OR. — [Verkada POI-only](https://www.verkada.com/blog/a-closer-look-at-person-of-interest-only-face-search/); [Verkada availability](https://verkada.com/cameras-availability)
- **Rhombus:** described above. Per-camera toggle, up to 5 matchmaker photos, "forget" deletion, and advice not to deploy in Illinois. — [Rhombus BIPA blog](https://www.rhombus.com/blog/staying-in-compliance-with-ccpa-and-bipa-for-video-security); [Rhombus help](https://support.rhombussystems.com/hc/en-us/articles/32668973468685-Managing-Facial-Recognition)
- **Spot AI:** its blog describes people search that "combines facial and appearance features" with reference-image upload, while its comparison pages answer "No" to using facial recognition. This contradiction is unresolved. Its attribute search covers clothing colours. — [Spot AI blog](https://www.spot.ai/blog/video-search-just-got-faster-and-smarter-with-attribute-search-and-people-search-with-faces); [Spot AI vs Oosto](https://www.spot.ai/compare/spot-ai-vs-oosto)
- **Paravision** (vendor and trade press):
  - Gen 7 reached the global top 5 in NIST FRTE 1:N (Jan 2025). — [Biometric Update, Jan 2025](https://www.biometricupdate.com/202501/paravisions-next-generation-algorithm-cracks-top-5-on-nist-frte-1n-benchmark)
  - Paravision led visa→border 1:N in the Sept 2026 NIST release. — [Biometric Update, Sept 2026](https://www.biometricupdate.com/202609/new-nist-frte-1n-results-illustrate-facial-recognition-accuracys-multidimensionality)
  - Paravision has an Android SDK with 1:1 and 1:N matching, and edge SDKs for Ambarella and Rockchip. Control iD chose Paravision for physical access control (June 2024). — [Biometric Update, Paravision company page](https://www.biometricupdate.com/companies/paravision)
- **Clearview AI:**
  - The Dutch DPA fined Clearview €30.5M (decision 16 May 2024, announced 3 Sept 2024) plus penalty payments of over €5M, and warned that Dutch organisations using Clearview act illegally. — [EDPB](https://www.edpb.europa.eu/news/dutch-supervisory-authority-imposes-a-fine-on-clearview-because-of-illegal-data-collection-for_et); [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/dutch-pa-fines-facial-recognition-company-gdpr-breach)
  - The UK's £7.5M fine was set aside in Oct 2023 because the First-tier Tribunal found the processing outside UK GDPR's territorial scope. — [Pinsent Masons](https://www.pinsentmasons.com/out-law/news/dutch-pa-fines-facial-recognition-company-gdpr-breach)
  - The BIPA class settlement was approved on 20 Mar 2025 and gives the class a 23% equity stake (about $51.75M). — [Constangy](https://www.constangy.com/newsroom/newsletters/moving-ahead-details-of-the-court-approved-clearview-settlement) (from `legal_limits.md`)
- **Buyer expectations** (from earlier roadmap research): face terminals and CCTV face software record named clock-in/out punches that feed shift, overtime and payroll rules, while HR and return-to-office buyers want per-person office days against a policy. Hybrid attendance apps cost about $2.50–$5 per user per month. — `research_notes/AI office monitoring feature roadmap/attendance_checkin_integrations.md` (sources cited there, e.g. [Kisi](https://docs.kisi.io/references/plans_and_features/feature_matrix), [Envoy](https://envoy.com/workplace-compliance-security-safety/envoy-most-loved-integrations))

### Inferences
- Buyers who want face attendance already have a cheap, purpose-built answer: a ZKTeco or Hikvision terminal with IR liveness and payroll export. Roomlog cannot beat that on cost or certification with an RGB webcam and open models. Roomlog's differentiator is what the terminal cannot see: time actually present, room-level presence and tailgating, all from anonymous tracks. The best product move is to **ingest** terminal, badge or app events by webhook or CSV and fuse them with door tracks, rather than re-implementing face recognition.
- If a native face option is built anyway, the market norms to match are:
  - off by default with an org-level opt-in;
  - a per-camera toggle;
  - a POI- or enrolled-only mode that discards non-matches;
  - "forget person";
  - geo-restriction (Illinois/Portland off; Italy not offered);
  - a match log;
  - no face images kept.
- Do not market "no facial recognition" while doing appearance or face search, which is the Spot AI contradiction. Say exactly which identity signals are computed.

### Gaps
- Dahua face terminals and DeepinView cameras were not researched.
- No independent accuracy data exists for ZKTeco or Hikvision terminals. They are not obviously in NIST FRTE under those brand names, and this was not checked.
- Rhombus and Verkada thresholds, accuracy, and retention defaults for unmatched faces are not published in the sources found.
- No buyer survey was found on willingness to accept face attendance compared with badges in offices.
