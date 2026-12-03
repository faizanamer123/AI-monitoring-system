# Open-vocabulary detectors and vision-language models for "describe it in words" custom office detections

Scope: which open-vocabulary detectors and VLMs could power new Roomlog detections (e.g. "person eating", "person scrolling a phone", "bag left on a desk", "whiteboard in use", "two people talking"); how accurate and fast they are locally; licences; how to bolt them onto the existing YOLO11-pose + ByteTrack + COCO detector + rules pipeline; cloud VLM costs and privacy; what commercial camera platforms ship; and how to evaluate and guard custom detections. Researched November 2026. Vendor claims are labelled **[vendor claim]**. Third-party aggregator figures are labelled **[aggregator]**.

## 1. Open-vocabulary detectors: zero-shot accuracy, speed, licences, office objects

### Takeaway
The YOLO-style open-vocabulary detectors (YOLOE, YOLO-World) are the only ones fast enough to run per frame next to Roomlog's existing pipeline. YOLOE is the stronger and newer of the two (LVIS AP 35.2 for YOLOE-11-L versus 26.8 for YOLO-World-v2.1-L; up to 40.6 for YOLOE-26x). It exports with the prompt baked in, but it is AGPL-3.0, which is the same licence situation Roomlog already has with YOLO11. Grounding DINO 1.5/1.6 and DINO-X are more accurate (LVIS-minival 55.7 to 59.8 AP) but are offered through a hosted API. OWLv2, Florence-2 and OmDet-Turbo are permissively licensed (Apache-2.0 or MIT) but slower or weaker. All of these drop sharply on out-of-distribution data: zero-shot Grounding DINO scores 49.2 mAP on ODinW-13 but 15.7 on RF100-VL, while 10-shot fine-tuning reaches 33.7. Text prompts are therefore a starting point, and a labelled sample is still needed.

### Cited Findings
**YOLOE (THU-MIG, ICCV 2025; also packaged by Ultralytics)**
- Zero-shot LVIS minival (Fixed AP, text prompt / visual prompt): YOLOE-v8-S 27.9/26.2, v8-M 32.6/31.0, v8-L 35.9/34.2; YOLOE-11-S 27.5/26.3, 11-M 33.0/31.4, 11-L 35.2/33.7. Rare-class APr for YOLOE-11-L is 29.1 (text) — [THU-MIG/yoloe README](https://github.com/THU-MIG/yoloe)
- Throughput (text prompt / visual prompt): YOLOE-v8-S 305.8/64.3 FPS, YOLOE-11-S 301.2/73.3, YOLOE-11-L 130.5/35.1. The README says FPS was measured "on T4 with TensorRT and iPhone 12 with CoreML", but it does not say which device each number belongs to — [THU-MIG/yoloe](https://github.com/THU-MIG/yoloe)
- Author claim: "YOLOE-v8-S surpasses YOLO-Worldv2-S by 3.5 AP with 3× less training cost and 1.4× inference speedup". Training took 12–23.5 h on 8× RTX 4090 — [THU-MIG/yoloe](https://github.com/THU-MIG/yoloe)
- COCO transfer with linear probing (10 epochs) reaches 35.6–45.4 box AP. Full tuning reaches 45.0–53.0 AP. The authors claim YOLOE-v8-L beats closed-set YOLOv8-L by 0.6 AP with "nearly 4× less training time" — [THU-MIG/yoloe](https://github.com/THU-MIG/yoloe)
- Newer Ultralytics YOLOE-26 (LVIS minival, text/visual): 26n 24.7/21.9, 26s 30.8/28.6, 26m 35.4/33.9, 26l 37.8/36.3, 26x 40.6/38.5. The prompt-free 26x scores 29.9 (end-to-end) — [Ultralytics YOLOE docs](https://docs.ultralytics.com/models/yoloe/)
- Three modes: text prompts (`set_classes([...])`), visual prompts (example boxes), and prompt-free with a built-in 4,585-name vocabulary. Text-prompt re-parameterisation (RepRTA) "is folded away at export, so it costs nothing per frame". Matching prompt embeddings against region features still runs on every pass: on CPU, yoloe-26s costs about 19% more at 1,203 classes and about 89% more at 4,585 classes — [Ultralytics YOLOE docs](https://docs.ultralytics.com/models/yoloe/)
- Exports to ONNX, OpenVINO, TensorRT, CoreML, LiteRT and RKNN. Classes are baked in at export, so changing a prompt means re-exporting. Embeddings can be saved with `save_prompt_embeddings()` — [Ultralytics YOLOE docs](https://docs.ultralytics.com/models/yoloe/)
- Licence: THU-MIG repo is AGPL-3.0 — [THU-MIG/yoloe](https://github.com/THU-MIG/yoloe). For the Ultralytics package, a maintainer says production use means choosing "AGPL-3.0 compliance (open-source your entire derivative)" or an Enterprise License — [Ultralytics YOLOE docs](https://docs.ultralytics.com/models/yoloe/)

**YOLO-World (Tencent AILab, CVPR 2024)**
- YOLO-World-v2.1 zero-shot LVIS AP at 640 px: S 18.5, M 24.1, L 26.8, X 28.6. APr is 12.6 / 16.9 / 19.8 / 22.0 — [AILab-CVC/YOLO-World](https://github.com/AILab-CVC/YOLO-World)
- Works "prompt-then-detect": vocabulary embeddings are re-parameterised into model weights. ONNX export and INT8 TFLite are available. TensorRT is listed as "coming soon". v2.1 was released 2025-02-08 — [AILab-CVC/YOLO-World](https://github.com/AILab-CVC/YOLO-World)
- Licence: GPL-3.0. The repo says YOLO-World "is supported for commercial usage" and gives a contact for commercial licences — [AILab-CVC/YOLO-World](https://github.com/AILab-CVC/YOLO-World)
- Ultralytics says to migrate by swapping `YOLOWorld` for `YOLOE`. YOLO-World has no masks, no visual prompts and no prompt-free mode — [Ultralytics YOLOE docs](https://docs.ultralytics.com/models/yoloe/)

**Grounding DINO family / DINO-X (IDEA Research)**
- Original Grounding DINO: 52.5 AP zero-shot on COCO and 26.1 mean AP on ODinW — [arXiv 2303.05499](https://arxiv.org/abs/2303.05499)
- Grounding DINO 1.5 Pro: 54.3 AP on COCO and 55.7 on LVIS-minival zero-shot. 1.5 Edge: 36.2 AP on LVIS-minival and 75.2 FPS with TensorRT — [arXiv 2405.10300](https://arxiv.org/abs/2405.10300). A search snippet of the paper PDF reports 1.5 Edge at "10+ FPS" with TensorRT at 640×640 on Orin NX, against 1.1 FPS for the original Grounding DINO-T on Orin NX. I did not read this in the full text — [Grounding DINO 1.5 PDF](https://arxiv.org/pdf/2405.10300)
- Grounding DINO 1.6 Pro: 55.4 AP on COCO, 57.7 on LVIS-minival and 51.1 on LVIS-val. The models are "hosted on DeepDataSpace" and need an API token, paid via the official platform. The repo code is Apache-2.0 — [Grounding-DINO-1.5-API](https://github.com/IDEA-Research/Grounding-DINO-1.5-API)
- DINO-X Pro: 56.0 AP on COCO, 59.8 on LVIS-minival and 52.4 on LVIS-val. Rare classes reach 63.3 and 56.5 AP, which the authors call +5.8 and +5.0 over the previous state of the art. It supports text, visual and "customized" prompts, plus a prompt-free "universal object prompt" — [arXiv 2411.14347](https://arxiv.org/abs/2411.14347)
- On a Jetson CPU, one edge benchmark measured Grounding DINO at 13,580 ms (ONNX Runtime) and 102,720 ms (OpenVINO) per inference. On the Jetson GPU it measured 1,082.7 ms (TensorRT) and 1,290.8 ms (PyTorch). These come from a search snippet; I did not verify them in the full text — [arXiv 2607.11356](https://arxiv.org/pdf/2607.11356)

**OWLv2 / NanoOWL, Florence-2, OmDet-Turbo**
- OWLv2 (Google) self-training raises LVIS rare-class AP from 31.2% to 44.6% (L/14). Self-training scales to over 1B examples — [arXiv 2306.09683](https://arxiv.org/abs/2306.09683). The model card gives the licence as Apache-2.0 and the intended users as "AI researchers" — [HF google/owlv2-base-patch16-ensemble](https://huggingface.co/google/owlv2-base-patch16-ensemble)
- NVIDIA NanoOWL (TensorRT, 768×768): OWL-ViT B/32 runs at 95 FPS with 28 mAP and B/16 at 25 FPS with 31.7 mAP on Jetson AGX Orin. The Orin Nano figure is "TBD". It is Apache-2.0 and supports "tree prompts" (detect, then classify inside each box) — [NVIDIA-AI-IOT/nanoowl](https://github.com/NVIDIA-AI-IOT/nanoowl)
- Measured on Jetson AGX Orin: NanoOWL B/32 FP16 takes 9.81 ms, B/16 FP16 39.15 ms and L/14 FP16 195.69 ms. YOLO-World-S in PyTorch without TensorRT takes 26.07 ms and YOLO-World-X 45.59 ms. YOLO-World with EfficientViT-SAM runs end to end at about 26 FPS — [Frontiers in Robotics & AI 2025](https://www.frontiersin.org/journals/robotics-and-ai/articles/10.3389/frobt.2025.1693988/full)
- Florence-2 (Microsoft): MIT licence, base 0.23B and large 0.77B. Zero-shot COCO detection mAP is 34.7 (base) and 37.5 (large); fine-tuned it is 41.4 and 43.4. Tasks are captioning, phrase grounding, object detection, dense region captioning and OCR — [HF microsoft/Florence-2-large](https://huggingface.co/microsoft/Florence-2-large)
- OmDet-Turbo (Swin-T): Apache-2.0. The model card lists it as "0.1B" parameters and gives no speed or accuracy figures (see arXiv 2403.06892) — [HF omlab/omdet-turbo-swin-tiny-hf](https://huggingface.co/omlab/omdet-turbo-swin-tiny-hf)

**Reality check on out-of-distribution data (RF100-VL, 100 real-world Roboflow datasets)**
- Zero-shot mAP averaged over all 100 datasets: Grounding DINO 15.7, OWLv2 13.6, MQ-GLIP 12.2, Detic 9.5, Gemini 2.5 Pro (class names) 11.6, Qwen2.5-VL-72B (class names) 5.6, and 7.6 with instructions only. The same Grounding DINO scores 49.2 mAP on ODinW-13 — [RF100-VL, arXiv 2505.20612](https://arxiv.org/html/2505.20612v3)
- With 10-shot fine-tuning, Grounding DINO reaches 33.7 and YOLOv8s with federated loss 23.6, while in-context prompting of Gemini 2.5 Pro with images reaches only 9.8. The authors write that "all gradient-based fine-tuning baselines outperform in-context visual prompting and multi-modal prompting methods" — [RF100-VL](https://arxiv.org/html/2505.20612v3)
- The authors partly attribute the MLLM deficit to MLLMs not producing per-box confidence scores or NMS. Annotator instructions helped Qwen but made Gemini worse — [RF100-VL](https://arxiv.org/html/2505.20612v3)

### Inferences
- **Fit with Roomlog's speed budget:** Roomlog already runs at about 75 fps of model inference on a T4. YOLOE-11-S at about 300 FPS (text prompt, TensorRT T4 per the README's hardware note) could run as a second detector at little cost. With a handful of custom prompts, the per-frame embedding overhead should be far below the +19% measured at 1,203 classes. That is an extrapolation and needs measuring on the laptop CPU and Apple Silicon.
- **Licence:** YOLOE (AGPL-3.0) adds no new licence category, because Roomlog's YOLO11 is already AGPL/Ultralytics. YOLO-World is GPL-3.0, a different copyleft. The Apache/MIT options are OWLv2/NanoOWL, Florence-2 and OmDet-Turbo; their weights may still carry dataset-derived terms I did not check. Grounding DINO 1.5/1.6 and DINO-X run off-site as an API, which conflicts with "local, no video kept".
- **Office objects:** "cell phone", "cup", "laptop", "backpack", "handbag", "keyboard" and "mouse" are already COCO classes, so the existing detector covers them. Open vocabulary mainly adds objects such as "whiteboard", "headphones/headset", "food container", "badge", "coat on chair" and "box". Small held objects (a phone in a hand at webcam distance) are hard for every detector, and the RF100-VL numbers suggest zero-shot quality will be uneven. Each new prompt needs per-prompt validation on Roomlog footage.
- **Actions:** Open-vocabulary detectors find nouns, not actions. "Person eating" or "two people talking" should be built as rules over detector, tracker and pose outputs (e.g. food or cup near the face keypoints, two tracks facing each other within distance X for T seconds), or as a VLM confirmation step (section 4). Prompting a box detector with a verb phrase is not a substitute.
- YOLOE's visual-prompt mode (draw a box around an example) and linear probing suit a "custom detection" UI: the user types a prompt, marks a few examples, and the system fine-tunes a head. This matches the RF100-VL finding that a few labelled shots beat prompting.

### Gaps
- No primary measurement of YOLOE or YOLO-World latency on a laptop CPU or Apple Silicon (MPS/CoreML) was found. The CoreML FPS in the YOLOE README is not mapped to a model.
- No per-class zero-shot AP for office-specific objects (whiteboard, headphones, phone-in-hand) was found for any of these detectors.
- The licence of the Grounding DINO 1.5 Edge weights, and whether the weights were released at all, could not be confirmed. DINO-X availability (API-only) was not confirmed on a fetched page.
- The OmDet-Turbo speed and accuracy figures (arXiv 2403.06892) were not retrieved.

## 2. Local VLMs for frames and clips: accuracy on activity benchmarks, latency, memory, licences, hallucination

### Takeaway
Small open VLMs (2B–8B) are capable on general video QA: Qwen2.5-VL-7B scores 65.1 on Video-MME (no subtitles), 69.6 on MVBench and 70.5 on PerceptionTest. But they hallucinate, and they lean towards answering "yes", which is the failure mode a confirmation step must guard against. They are too slow to run on every frame. On a Jetson AGX Orin, Qwen3-VL-2B (INT4) takes about 0.3 s to prefill 2,048 tokens and decodes at about 89 tok/s, so they suit event-triggered checks. Licences differ more than the benchmarks do: Qwen3-VL, Qwen2.5-VL-7B, SmolVLM2, InternVL3, LLaVA-Video and Moondream2 are permissive. Qwen2.5-VL-3B (Qwen Research License) and Apple FastVLM are non-commercial. Moondream 3 is BSL. PaliGemma/Gemma carry the Gemma terms.

### Cited Findings
**Accuracy on video and activity benchmarks (self-reported unless noted)**
- Qwen2.5-VL-7B-Instruct: Video-MME 65.1 (no subtitles) / 71.6 (with subtitles), MVBench 69.6, PerceptionTest 70.5, LongVideoBench 54.7, MLVU 70.2, TempCompass 71.7. Licence Apache-2.0. Video is sampled with dynamic FPS; the example uses `fps: 1.0` and `max_pixels` 360×420 — [HF Qwen2.5-VL-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-VL-7B-Instruct)
- Qwen2.5-VL-3B-Instruct: Video-MME 67.6/61.5 (the pair is unlabelled; likely with/without subtitles), MVBench 67.0, PerceptionTest 66.9, LongVideoBench 54.2, MLVU 68.2 — [HF Qwen2.5-VL-3B-Instruct](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct). **Licence: Qwen RESEARCH LICENSE, "FOR NON-COMMERCIAL PURPOSES ONLY"; commercial users "shall request a license"** — [Qwen2.5-VL-3B LICENSE](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct/blob/main/LICENSE)
- Qwen3-VL: Apache-2.0. Sizes 2B, 4B, 8B, 30B-A3B, 32B and 235B-A22B were released between Sept 23 and Oct 21, 2025, with FP8 variants. Default video sampling is 2 fps, at 256–16,384 visual tokens per video — [QwenLM/Qwen3-VL](https://github.com/QwenLM/Qwen3-VL). It adds "Text–Timestamp Alignment" for event localisation and has a native 256K context — [HF Qwen3-VL-8B-Instruct](https://huggingface.co/Qwen/Qwen3-VL-8B-Instruct). The tech report says the 8B is "competitive with the significantly larger Qwen2.5-VL 72B" on video — [arXiv 2511.21631](https://arxiv.org/html/2511.21631). **[aggregator]** Qwen3-VL-8B-Instruct: Video-MME 71.4, MVBench 68.7 — [codesota](https://www.codesota.com/model/qwen3-vl-8b-instruct). On the harder Video-MME-v2, Qwen3-VL-8B scores 27.9 and 4B 26.2 — [arXiv 2604.05015](https://arxiv.org/pdf/2604.05015)
- LLaVA-Video-7B-Qwen2: MVBench 58.6, NExT-QA 83.2, ActivityNet-QA 56.5, PerceptionTest 67.9, EgoSchema 57.3, MLVU 70.8. At most 64 frames. Apache-2.0 (training-data licences not stated) — [HF lmms-lab/LLaVA-Video-7B-Qwen2](https://huggingface.co/lmms-lab/LLaVA-Video-7B-Qwen2)
- SmolVLM2 (Apache-2.0): 2.2B scores Video-MME 52.1, MLVU 55.2, MVBench 46.27; 500M 42.2/47.3/39.73; 256M 33.7/40.6/32.7. Video inference needs "only 5.2GB of GPU RAM". The card lists "evaluating or scoring individuals" as a prohibited use — [HF SmolVLM2-2.2B-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM2-2.2B-Instruct). Released Feb 20, 2025, with MLX support for Apple Silicon — [HF blog SmolVLM2](https://huggingface.co/blog/smolvlm2)
- InternVL3: sizes 1B, 2B, 8B, 9B, 14B, 38B and 78B. MIT licence, with the Qwen2.5 component under Apache-2.0. Video and hallucination scores are published only as chart images — [HF OpenGVLab/InternVL3-8B](https://huggingface.co/OpenGVLab/InternVL3-8B)
- Moondream2 (2B, Apache-2.0, latest release 2025-06-21) offers query, caption, detect, point and open-vocabulary tagging. COCO detection is 30.5–51.2 across releases — [HF vikhyatk/moondream2](https://huggingface.co/vikhyatk/moondream2). Moondream 3 Preview is a 9B-total / 2B-active MoE under **Business Source License 1.1**. Internal production use is allowed, but offering a competing hosted service needs an agreement — [HF moondream3-preview](https://huggingface.co/moondream/moondream3-preview)
- Apple FastVLM (CVPR 2025): the authors claim 85× faster time-to-first-token than LLaVA-OneVision-0.5B at 1152×1152 with a 3.4× smaller encoder — [arXiv 2412.13303](https://arxiv.org/abs/2412.13303). 0.5B/1.5B/7B Apple Silicon exports and an iOS/macOS demo are provided — [apple/ml-fastvlm](https://github.com/apple/ml-fastvlm). **Weights are licensed "exclusively for Research Purposes", excluding "use in any commercial product or service"** — [ml-fastvlm LICENSE_MODEL](https://github.com/apple/ml-fastvlm/blob/main/LICENSE_MODEL)
- PaliGemma 2 (3B/10B/28B): Gemma terms plus the Gemma Prohibited Use Policy. It is a base model meant for fine-tuning (detection and segmentation are possible after fine-tuning) and "is not a multi-turn chatbot" — [HF paligemma2-3b-pt-224](https://huggingface.co/google/paligemma2-3b-pt-224)

**Latency on edge hardware**
- NVIDIA TensorRT Edge-LLM, Jetson AGX Orin 64GB, INT4 AWQ, batch 1, 2,048-token prefill: Qwen3-VL-2B prefills in 298.4 ms and decodes at 88.7 tok/s; 4B 757.7 ms / 50.8 tok/s; 8B 1,388.1 ms / 30.6 tok/s. On Jetson AGX Thor (NVFP4), Qwen3-VL-2B prefills in 28.0 ms at 136 tok/s. The vision-encoder (ViT) time is reported separately and is not included in these numbers — [TensorRT Edge-LLM benchmarks](https://nvidia.github.io/TensorRT-Edge-LLM/latest/user_guide/performance/performance-benchmarks.html)
- Forum reports, not controlled benchmarks: one user got about 30 tok/s for Qwen2.5-VL-3B (W4A16, vLLM) on an AGX Orin; NVIDIA staff report 225.65 output tok/s at concurrency 8 — [NVIDIA forum](https://forums.developer.nvidia.com/t/the-token-speed-of-qwen-2-5-vl-3b-model-is-very-lower-on-jeston-agx-orin/345073). VILA1.5-3B on Orin runs at "~7fps" — [NVIDIA forum](https://forums.developer.nvidia.com/t/vlm-refresh-rate/315785/4)

**Hallucination**
- VideoHallucer balances yes and no answers and scores a pair as correct only when both the basic and the hallucinated question are answered correctly. "The majority of current models exhibit significant issues with hallucinations." Most models answer "yes" more often than the ground truth. Leaderboard: GPT-4o 53.3 overall versus humans at 85. The leaderboard figures come from the project README/site — [VideoHallucer, arXiv 2406.16338](https://arxiv.org/html/2406.16338v1); [VideoHallucer GitHub](https://github.com/patrick-tssn/VideoHallucer)
- An AAAI paper (SmartEyes, retail theft) argues that running a VLM on raw continuous video increases false positives. Restricting the VLM to a narrower "differencing" task reduced hallucination by 44% versus a vanilla VLM — [AAAI SmartEyes](https://ojs.aaai.org/index.php/AAAI/article/view/42339/46300)
- Qwen3-VL claims its flagship Thinking model beats Gemini-2.5-Pro, GPT-5 and Claude Opus 4.1 on HallusionBench by 3.0, 1.0 and 6.3 points. For the 2B/4B/8B models it only says there is a "negligible drop" — [arXiv 2511.21631](https://arxiv.org/html/2511.21631)
- Claude's vision docs: Claude "might hallucinate or make mistakes when interpreting low-quality, rotated, or very small images under 200 pixels". Counts are approximate — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)

### Inferences
- **Recommended local VLM shortlist for commercial use:** Qwen3-VL-2B/4B (Apache-2.0, 2 fps video native, Jetson numbers published), SmolVLM2-2.2B/500M (Apache-2.0, 5.2 GB, MLX on Mac), and Moondream2 (Apache-2.0, built-in detect and point). Exclude Qwen2.5-VL-3B and FastVLM unless a commercial licence is obtained. Moondream 3 is fine for internal deployment but not for a hosted service.
- **Per-check latency:** a yes/no verdict on one or a few 448–720 px frames is roughly 300–1,500 visual tokens plus a short prompt. On an AGX Orin with Qwen3-VL-2B that is about 0.2–0.3 s of prefill, a few output tokens, plus ViT encoding. That gives roughly 1–3 checks per second per device, which works for event confirmation but not for a 9.5–30 fps stream. Laptop GPUs and M-series need in-house measurement.
- Public benchmarks (Video-MME, MVBench, PerceptionTest, NExT-QA) mix many skills and are not office- or CCTV-specific. A 65–70% score says little about precision on "is this person eating?" from a ceiling camera. Per-prompt evaluation on Roomlog footage is required (section 5).
- Because of the yes-bias, a confirmation prompt should be balanced (e.g. ask the model to choose between "eating" and "not eating, e.g. drinking, talking, hand near face"), and the false-confirmation rate should be measured on negatives, not only on positives.

### Gaps
- No primary per-frame latency figures were found for these VLMs on a laptop RTX GPU or Apple M-series (MLX/llama.cpp). FastVLM's hardware for its TTFT claims was not stated on the abstract page.
- Official Qwen3-VL-2B/4B/8B video benchmark tables (Video-MME, MVBench) were not retrievable as text. Only an aggregator figure for the 8B is available.
- InternVL3 video numbers and Gemma 3 video ability were not extracted (charts only). Gemma 3 licence terms were not fetched directly.
- No public benchmark measures VLM precision or recall on office activities ("eating at desk", "phone scrolling", "whiteboard in use") from fixed overhead cameras.

## 3. Cloud VLMs for occasional verification: cost, latency, privacy

### Takeaway
Cloud verification of short, event-triggered clips or frames is cheap: a 1280×720 frame costs about $0.12 per 1,000 frames on Claude Haiku 5.5, $0.60 on GPT-4.1-mini and $2.76 on GPT-4o. Continuous cloud analysis costs roughly $17–$836 per camera per month on Gemini depending on model and resolution, before output tokens. The main cost of cloud verification is privacy, not money: every verification ships a frame of identifiable people off-site. That contradicts Roomlog's "keeps no video by default" promise unless it is an explicit opt-in with redaction.

### Cited Findings
**Gemini (video-native)**
- Video is sampled at 1 FPS by default; `fps` is configurable in (0, 24]. Each frame is 66 tokens at low media resolution and 258 tokens otherwise. Audio is 32 tokens/s. In total that is "approximately 100 tokens per second of video at default (low) media resolution" and about 300 at high. A 1M context holds about 3 h at low resolution. Clipping with `start_offset`/`end_offset` bills only the clipped interval — [Gemini video understanding](https://aistudio.google.com/docs/video-understanding)
- Prices per 1M input tokens (text/image/video) / output: Gemini 2.5 Flash-Lite $0.10/$0.40; 2.5 Flash $0.30/$2.50; 3 Flash Preview $0.50/$3.00; 2.5 Pro $1.25/$10.00 (≤200k-token prompts); 3.1 Pro Preview $2.00/$12.00. Batch is 50% off. On the free tier, content "is used to improve Google's products"; on the paid tier it is not — [Gemini API pricing](https://aistudio.google.com/docs/pricing)

**Claude**
- Images are processed in 28×28 patches, so tokens = ⌈w/28⌉ × ⌈h/28⌉. Claude 4.7 and later models use a high-resolution tier (2,576 px long edge, max 4,784 tokens); older models use the standard tier (1,568 px, 1,568 tokens). A 1000×1000 image costs 1,296 tokens, about $1.30 per 1,000 images on Haiku 4.5 — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)
- Prices per MTok input/output: Haiku 5.5 $0.10/$0.50 (prompts ≤100k tokens), Haiku 4.5 $1/$5, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20. Batch is 50% off. US-only inference (`inference_geo: "us"`) costs 1.1× — [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- Claude "cannot be used to name people in images and refuses to do so" — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision)

**OpenAI**
- GPT-4o and GPT-4.1 are tile-based: 85 base tokens + 170 per 512 px tile, and "low" detail costs only the 85 base tokens. GPT-4.1-mini is patch-based (32 px patches × 1.62). The GPT-5.x family uses a ×1.2 multiplier. Listed limitations include approximate counts and weak precise spatial localisation — [OpenAI images & vision guide](https://developers.openai.com/api/docs/guides/images-vision)
- Prices per 1M input/output: gpt-4.1 $2.00/$8.00, gpt-4.1-mini $0.40/$1.60, gpt-4o $2.50/$10.00, gpt-4o-mini $0.15/$0.60, gpt-5.4-mini $0.75/$4.50, gpt-5-mini $0.25/$2.00. Batch is 50% off — [OpenAI pricing](https://developers.openai.com/api/docs/pricing)

**Vendor statement on continuous cost**
- **[vendor-side claim, unverified]** Running a general-purpose LLM over continuous video for a month "would cost more than $5,000" (Ambient.ai context) — [Techstrong.ai](https://techstrong.ai/articles/ambient-ai-extends-ai-ability-to-analyze-video-files-to-improve-physical-security/)

### Inferences (arithmetic from the cited rates; input tokens only, excluding prompt text and output)
- **Event-triggered frame verification at 1280×720:**
  - Claude: ⌈1280/28⌉ × ⌈720/28⌉ = 46 × 26 = 1,196 tokens. That is about $0.12 per 1,000 frames on Haiku 5.5, $1.20 on Haiku 4.5, $2.39 on Sonnet 5.5 and $4.78 on Opus 5.5.
  - GPT-4.1-mini: 40 × 23 patches × 1.62 ≈ 1,491 tokens, about $0.60 per 1,000.
  - GPT-4o "high": 6 tiles → 1,105 tokens, about $2.76 per 1,000. GPT-4o "low": 85 tokens, about $0.21 per 1,000.
  - At 50 events per camera per day × 3 frames (about 4,500 frames per month), cloud verification costs between about $0.50 (Haiku 5.5) and $11 (Sonnet 5.5) per camera per month.
- **Continuous 1 fps analysis, video-only tokens, 720 h/month:**
  - Gemini at low resolution (66 tok/frame): about $17 (2.5 Flash-Lite), $51 (2.5 Flash) or $214 (2.5 Pro) per camera per month.
  - Gemini at default resolution (258 tok/frame): about $67, $201 or $836.
  - Per-frame Claude at 1 fps would be about $310/month on Haiku 5.5 and $6,200/month on Sonnet 5.5. Continuous cloud analysis only makes sense with Gemini's video tokenisation or heavy frame dropping.
  - The ">$5,000/month" vendor claim fits frontier models at high frame rates, not the cheapest tiers.
- **Privacy:** sending frames off-site moves identifiable images of employees to a processor. It needs a lawful basis, a processor agreement, a DPIA and an employee notice, and it breaks Roomlog's local-only, no-video default. If offered at all, cloud verification should be off by default, per-rule opt-in, and limited to minimal crops: person boxes blurred except hands and the object, or keypoint-only renderings. Free-tier APIs whose content is used for training (e.g. Gemini free tier) must never be used.
- **Latency:** with no primary latency figures found, assume seconds per call. That is acceptable for "confirm, then log" but not for real-time overlays.

### Gaps
- No primary latency (p50/p95) figures were found for Gemini, OpenAI or Claude vision calls on single frames or short clips.
- Data-retention and zero-data-retention terms for image inputs (OpenAI, Anthropic) were not fetched. Only the Gemini free and paid training-use statement was confirmed.
- Gemini's per-image (non-video) tokenisation for a 1280×720 still image was not fetched; the estimates use video-frame rates.

## 4. Architectures in practice and what commercial platforms ship

### Takeaway
The industry has converged on three patterns:
1. Natural-language search over indexed footage (CLIP/SigLIP-style embeddings or VLM captions): Verkada, Eagle Eye, Rhombus, Coram, and Milestone (planned).
2. Natural-language "custom alerts" that run a generative model on the live stream: Verkada AI-powered alerts (Oct 2024), Rhombus Custom Events (2026), Coram, and Spot AI Iris.
3. Detector-triggers-then-VLM-verifies cascades, documented most openly by NVIDIA VSS (Grounding DINO or RT-DETR, then behaviour rules, then a Cosmos VLM verdict of confirmed or rejected).

Reliability data is almost entirely vendor marketing. The one concrete safety valve that has shipped is Verkada's "estimated daily alerts" preview with a precise-to-broad slider. NVIDIA openly warns that its default prompts "may cause false positives".

### Cited Findings
**Event-triggered VLM verification (NVIDIA Metropolis VSS)**
- Alert Verification workflow: a CV service runs detection and tracking and publishes metadata, Behavior Analytics turns that metadata into candidate alerts, and the clip is sent to a VLM whose Yes/No or A/B answer is parsed into `confirmed`, `rejected` or `verification-failed`. The default detector is Grounding DINO ("person", threshold 0.5, multiple classes allowed); RT-DETR is optional. The default VLM is Cosmos3 Nano Reasoner. Clips can be "about a couple of seconds". Tested capacity is 1 stream by default, up to 4 at 30 FPS on RTX PRO 6000, and 1 on edge devices. Efficient Video Sampling cut VLM latency about 20% for about a 1% accuracy drop. No false-positive reduction figure is published — [NVIDIA VSS alert verification](https://docs.nvidia.com/vss/latest/agent-workflow-alert-verification.html)
- The VLM "only runs on candidate alerts", so "it is invoked more sporadically and hence has lower GPU requirements, but depends on an upstream entity to generate 'candidate' alerts" — [NVIDIA VSS 3.2.1 alert verification](https://docs.nvidia.com/vss/3.2.1/agent-workflow-alert-verification.html)
- Real-Time Alerts mode is the alternative: the VLM evaluates every `chunk_duration` (default 30 s, 5 s overlap) against a natural-language rule. "A real-time rule has no separate threshold, sensitivity, or cooldown field", and "the default sample prompt may cause false positives on some streams". Empty-generation warnings can produce "incomplete/unreliable alert verdicts" — [NVIDIA VSS real-time alerts](https://docs.nvidia.com/vss/latest/agent-workflow-rt-alert.html)

**Embedding search building blocks**
- SigLIP 2 (Feb 21, 2025) is a multilingual vision-language encoder family: Base 86M, Large 303M, So400m and Giant 1B. It improves zero-shot classification and image-text retrieval over SigLIP, and its NaFlex variants handle dynamic resolution. Image embeddings come from `get_image_features`. The blog does not state a licence — [HF blog SigLIP 2](https://huggingface.co/blog/siglip2)
- Ambient.ai describes natural-language search as a feature of "CLIP-based competitors" — [Ambient Pulsar blog](https://ambient.ai/blog/introducing-ambient-pulsar-agentic-physical-security)

**Commercial platforms**
- **Verkada AI-powered alerts** (available Oct 3, 2024): freeform "everyday language" alerts, generative AI, hybrid cloud (camera plus backend). Before saving, the UI shows an estimated number of daily alerts from the camera's history, with a "More Precise"–"More Broad" slider; the example shows about 271 versus 3 alerts per day. Example prompts include "person not wearing a medical mask" and "person with light hair and a green tattoo". No accuracy or false-positive data is given — [Verkada blog](https://www.verkada.com/blog/introducing-ai-powered-alerts/). AI-powered search is "available in English only" — [Verkada AI-powered search](https://verkada.com/blog/ai-powered-search)
- **Rhombus**: AI Search (natural-language footage search) launched April 2025 — [National Law Review press release](https://natlawreview.com/press-releases/rhombus-launches-ai-search-power-instant-security-footage-investigation-and). "Custom Events" (2026) lets users describe a condition in plain language and get true/false, count or percentage outputs and alerts, using "LLM-based detection". Customers can choose Rhombus's model or ChatGPT, Claude, Gemini or Grok — [SecurityInfoWatch](https://www.securityinfowatch.com/video-surveillance/video-analytics/product/55359771/rhombus-systems-rhombus-releases-custom-events-to-help-organizations-define-and-track-security-conditions); [Rhombus Insights](https://www.rhombus.com/ai-insights/). The primary page returned 403. Secondary sources conflict on whether it launched at ISC West or GSX 2026.
- **Spot AI Iris** (Apr 10, 2025): a conversational "universal video AI agent builder". Agents are trained with examples of what to detect and what not to detect. **[vendor claim]** A detector can be built "with 8 minutes and 20 training images" versus "8 weeks and thousands" of images. No accuracy claims — [AI News](https://www.artificialintelligence-news.com/news/spot-ai-introduces-the-worlds-first-universal-ai-agent-builder-for-security-cameras/)
- **Coram AI**: plain-English custom alerts and natural-language search on existing ONVIF/RTSP cameras, "powered by large language models". The architecture is undocumented, and sources are vendor or competitor pages — [Coram](https://www.coram.ai/coram-ai-business-cctv); [Spot AI's Coram review](https://www.spot.ai/compare/review/coram-ai-review)
- **Ambient.ai Pulsar** (Nov 19, 2025): an "always-on reasoning" VLM on edge appliances, trained on more than 1M hours of enterprise video. **[vendor claim]** It "exceeds" GPT-5 and Gemini 2.5 Pro on physical-security tasks at "50× higher efficiency", with no methodology given — [Ambient blog](https://ambient.ai/blog/introducing-ambient-pulsar-agentic-physical-security). **[vendor claim]** "Up to 95% fewer false alarms", with 80% of alerts resolved in under a minute — [SecurityInfoWatch](https://www.securityinfowatch.com/ai/product/55332552/ambientai-ambientai-launches-pulsar-a-new-vision-language-model-for-physical-security)
- **Milestone (Hafnia VLM)**, Dec 22, 2025: a Video Summarization plug-in for the XProtect Smart Client (clip plus prompt returns a text summary that can be searched) and VLM-as-a-Service billed per API call. It is fine-tuned on 75,000 h of US/EU video with NVIDIA Cosmos Reason and is traffic-focused. Natural-language AI Search is promised "by the end of 2026" — [Milestone press release](https://www.milestonesys.com/press-releases/milestone-launches-vision-language-model/); [Milestone AI for security operations](https://www.milestonesys.com/press-releases/ai-built-for-security-operations/)
- **Eagle Eye Networks Smart Video Search** (2022): natural-language queries such as "person with backpack" or "white Toyota car" across cameras, with near-real-time indexing and a `deepSearch` API — [Eagle Eye video search](https://www.een.com/video-search/); [EEN developer docs](https://developer.eagleeyenetworks.com/docs/video-search)

### Inferences
- **Proposed Roomlog architecture (local-first, three tiers):**
  - (1) The always-on fast path stays as is (YOLO11-pose + ByteTrack + COCO detector + rules), extended with a YOLOE text- or visual-prompt head for new nouns (whiteboard, headphones, food container) at near-zero per-frame cost.
  - (2) Custom "activity" detections are written as rule templates over tracks, keypoints and objects: dwell, proximity, object-near-keypoint, object-without-person-for-T (e.g. "bag left on desk": a bag track stationary for more than N minutes with no person track within R). These become candidate events.
  - (3) An optional local VLM confirmer (Qwen3-VL-2B/4B or SmolVLM2) receives 2–4 frames or crops around each candidate and answers a constrained, balanced multiple-choice question. Only confirmed events are logged, as anonymous event rows, with the frames discarded. This copies NVIDIA's verification pattern and avoids its real-time-mode warning ("no threshold, sensitivity, or cooldown").
- Verkada's "estimated alerts per day" preview is worth copying: replaying a new rule over a recent sample, or over the event log, before enabling it gives the user a precision-versus-volume dial. Roomlog keeps no video, so the preview would have to run on live frames for a trial period, or on a user-supplied labelled clip set.
- Embedding search (SigLIP 2) needs stored frames or embeddings. Embeddings of people can be privacy-sensitive, so for Roomlog it would conflict with "no video by default". At most, store object or scene-level embeddings with person crops masked.
- Rhombus letting customers pick ChatGPT, Claude, Gemini or Grok implies that frames go to third-party clouds. This is a contrast point Roomlog can use: local by default.

### Gaps
- No independent (non-vendor) measurement of false-alarm rates for any commercial natural-language alert product was found.
- How Verkada, Coram and Rhombus run their alerts (frame rate, model, on-camera or cloud split) is not documented publicly.
- No primary Rhombus Custom Events release was retrieved (403), and the launch event is disputed between sources.

## 5. Honest evaluation of custom detections, and guardrails against banned uses

### Takeaway
Custom prompts must be treated as untested classifiers. Each one needs a per-prompt labelled sample from the target camera, precision and recall at a chosen operating point, a separate false-confirmation rate on hard negatives, and a review loop. The published evidence (RF100-VL, VideoHallucer, NVIDIA's own warnings) shows zero-shot prompts are unreliable out of domain and that VLMs are biased towards "yes". Guardrails must block prompts that infer emotions or identity. Emotion inference in the workplace has been prohibited in the EU since Feb 2, 2025 (AI Act Art. 5(1)(f)), and the existing tools make such prompts trivially easy: NanoOWL's own example is `[a face (interested, yawning / bored)]`.

### Cited Findings
- Fine-tuning on a few labelled shots beats prompting on real-world datasets: Grounding DINO goes from 15.7 mAP zero-shot to 33.7 with 10 shots. "All gradient-based fine-tuning baselines outperform in-context visual prompting" — [RF100-VL](https://arxiv.org/html/2505.20612v3)
- Yes/no-balanced evaluation with paired basic and hallucinated questions exposes the bias of most models towards "yes" — [VideoHallucer](https://arxiv.org/html/2406.16338v1)
- NVIDIA VSS has no threshold or sensitivity field for real-time VLM rules, and advises making prompts "as specific as possible". Verdicts that cannot be parsed are stored as `verification-failed` — [NVIDIA VSS RT alerts](https://docs.nvidia.com/vss/latest/agent-workflow-rt-alert.html); [NVIDIA VSS alert verification](https://docs.nvidia.com/vss/latest/agent-workflow-alert-verification.html)
- Verkada calibrates with an alert-volume preview from historical footage and a precision-to-broad slider — [Verkada blog](https://www.verkada.com/blog/introducing-ai-powered-alerts/). Spot AI trains with positive and negative examples — [AI News](https://www.artificialintelligence-news.com/news/spot-ai-introduces-the-worlds-first-universal-ai-agent-builder-for-security-cameras/)
- EU AI Act Art. 5(1)(f) prohibits AI systems "to infer emotions of a natural person in the areas of workplace and education institutions", except for medical or safety reasons. Art. 5(1)(g) prohibits biometric categorisation used to infer race, political opinions, trade-union membership, religious beliefs, sex life or sexual orientation. Art. 5(1)(e) prohibits untargeted scraping of facial images "from the internet or CCTV footage" to build facial-recognition databases. Article 5 applies from 2 February 2025 — [AI Act Art. 5](https://artificialintelligenceact.eu/article/5/)
- NanoOWL documents a tree prompt that classifies facial expression: `[a face (interested, yawning / bored)]` — [NVIDIA-AI-IOT/nanoowl](https://github.com/NVIDIA-AI-IOT/nanoowl)
- Vendors ship appearance-attribute prompts such as "person with light hair and a green tattoo" — [Verkada blog](https://www.verkada.com/blog/introducing-ai-powered-alerts/)
- Model-side policies: Claude refuses to name people in images — [Claude Vision docs](https://platform.claude.com/docs/en/build-with-claude/vision). SmolVLM2 prohibits "evaluating or scoring individuals" and "critical automated decision-making" — [HF SmolVLM2](https://huggingface.co/HuggingFaceTB/SmolVLM2-2.2B-Instruct). PaliGemma 2 defers to the Gemma Prohibited Use Policy — [HF PaliGemma 2](https://huggingface.co/google/paligemma2-3b-pt-224)

### Inferences
- **Evaluation protocol per custom detection** (to show in the UI as a "validation card"):
  - (a) Collect 50–200 positive and 200+ negative short samples from the user's own camera and angle, including hard negatives: drinking versus eating, phone held to the ear versus scrolling, an empty desk with a bag that its owner is still sitting near.
  - (b) Label at event level (start/end), not only per frame.
  - (c) Report precision, recall and false alarms per camera-hour at the chosen threshold, with 95% confidence intervals, plus the VLM's false-confirmation rate on negatives.
  - (d) Sweep the detector confidence, dwell time and VLM agreement (e.g. 2 of 3 frames) to pick an operating point.
  - (e) Ship the rule in "shadow mode" for a week, logging candidates for human thumbs up or down, before it raises alerts.
  - (f) Re-validate when the camera, lighting or model version changes.
  - This mirrors how Roomlog already scores built-in rules on MM-Office and MEVA, applied per prompt.
- **Prompt guardrails:**
  - (1) A deny-list and classifier on the prompt text for emotion or affect (happy, bored, stressed, engaged, attentive, mood), identity (name, who is, face match, same person as), protected or biometric attributes (race, religion, gender, age, pregnancy, disability, union), and appearance-based singling-out (tattoo, hair colour, clothing of a named person).
  - (2) An allow-list grammar: prompts must be about objects, zones, counts, durations and generic actions of "a person".
  - (3) The VLM output schema is restricted to the fixed choice set, so free text cannot leak descriptions of people.
  - (4) Output events stay anonymous (track IDs reset, no crops stored).
  - (5) Every new custom rule and its validation card goes into an audit log, so a works council can review what is being detected.
  - (6) Productivity-scoring prompts per individual ("how long does X look at the phone") should be blocked or aggregated to room level, consistent with SmolVLM2's "scoring individuals" prohibition and EU workplace-monitoring sensitivities.
- The "safety reasons" exception in Art. 5(1)(f) is narrow. Roomlog should not rely on it to permit emotion prompts.

### Gaps
- No published standard or vendor documentation was found for how Verkada, Rhombus or Coram filter disallowed prompts (e.g. emotion or identity) in their natural-language alert builders.
- No public dataset of labelled office activities from fixed cameras was found for benchmarking custom prompts. MM-Office (already used by Roomlog, non-commercial) is the nearest.
- Legal analysis of whether "person scrolling a phone" style productivity detections are lawful under GDPR, national employee-monitoring law or works-council rules is outside this scope and was not researched.
