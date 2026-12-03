/**
 * FAQ per page: rendered at the foot of each page and emitted as FAQPage JSON-LD.
 * Every answer traces to the repository (meta/RESEARCH.md); measured numbers are drawn
 * from facts.ts, never typed here. Answers stay under 70 words.
 */
import { BRANCH, MEVA_NOW, SPEED, TUNING } from './facts';

export interface QA { q: string; a: string }
export type FaqPage =
  | 'home' | 'capabilities' | 'setup-check' | 'how-it-works' | 'results' | 'privacy' | 'about' | 'get-started';

const two = (v: number) => v.toFixed(2);
const calls = MEVA_NOW.calls;

export const FAQS: Record<FaqPage, QA[]> = {
  home: [
    {
      q: 'Does it recognise who someone is?',
      a: 'Not in the room. There, each person is a number such as P3, for that video only, and P3 is not a name; someone gone for more than a few seconds gets a new one. The exception is the optional door check-in: it tries to recognise only people enrolled in it, logs anyone else as an unknown visitor, and keeps a picture of the whole view for each.',
    },
    {
      q: 'What does the door check-in keep?',
      a: 'It is optional and separate from the room monitor. For each person enrolled in it, it keeps their photos and face fingerprints in a folder outside the project, and logs their names and times. It reads every face the door camera sees large enough, and saves a picture of the whole view for each one it cannot match. The dashboard counts those pictures but never shows them.',
    },
    {
      q: 'How accurate is it?',
      a: `Far from perfect. On ${MEVA_NOW.clips} public test clips, on a scale where 1 means every event found and nothing made up, phone use scored ${two(MEVA_NOW.phone)} with the optional hand check, coming in and leaving ${two(MEVA_NOW.enterExit)}, and sitting down and standing up ${two(MEVA_NOW.sitStand)}. Calls are the weakest: ${calls.found} of ${calls.labelled} found, with ${calls.falseAlarms} false alarms. Not measured yet: how long people sit, stand or walk, and computer work.`,
    },
    {
      q: 'What hardware does it need?',
      a: `No graphics card is needed. The slow part is finding people: on a laptop processor that takes about ${(SPEED.laptopPose.ms / 1000).toFixed(1)} seconds per full-HD picture at the default setting. With a graphics card in the cloud it handled about ${SPEED.officeT4.fps} pictures a second, at an earlier, lighter setting. Whether it keeps up with a live webcam has not been measured. The install steps are written for Apple Silicon Macs.`,
    },
    {
      q: 'Can I use it commercially?',
      a: 'Check each part first. MM-Office, used to tune and test the rules, is licensed for non-commercial research use. The optional trained model learned from MEVA; the hand detector from EgoHands, COCO-Hand-S and HaGRID, each under its own terms. Ultralytics and its YOLO11 models, and the door check-in’s InsightFace face models, have their own licences. The project states no licence yet: ask its author.',
    },
  ],

  capabilities: [
    {
      q: 'Which of the six are on by default?',
      a: 'All six. Posture, sit down and stand up, and enter and exit need only the pose model; the three activities also need the object detector, which runs unless you pass --objects off. Two variants are opt-in: --skeleton-model for sit down and stand up, and --hands for phones. On a live camera, enter and exit stay silent until doors are marked.',
    },
    {
      q: 'Can a person be sitting and on a call at once?',
      a: 'Yes. Posture and activity are separate timelines that overlap, so P3 can be sitting and on_call at the same time. Moments such as sit down or enter are single instants on top. Each person has at most one activity at a time: a call beats phone use, and phone use beats working.',
    },
    {
      q: 'Which ones have been measured?',
      a: 'Sit down and stand up, enter and exit, phone use and calls were scored on 60 MEVA clips, filmed in a school cafeteria and a bus-station waiting room rather than offices. Detections were matched by type and time, not by person. Posture durations and working at a computer have never been scored.',
    },
    {
      q: 'Why does an activity drop out for a moment?',
      a: 'Activities are voted over 1.5 s and held through only 3 s of no activity, because no activity is a real answer and a longer hold would stretch every call. Posture is held through up to 10 s of unknown, so a seated person whose knees vanish behind a desk stays seated.',
    },
    {
      q: 'Will it work on a low-resolution camera?',
      a: 'Posture and the moments need only body keypoints, and the rules were tuned on 320×240 MM-Office footage. For phones and computers at that size, pass --objects person: each person\'s crop is enlarged before the search, so a phone of 5 to 10 pixels becomes 30 to 60. It costs one detector pass per person instead of one per frame.',
    },
  ],

  'setup-check': [
    {
      q: 'What does the setup check ask?',
      a: 'Four things: what it will watch (a webcam, a room camera, video files or low-resolution recordings), what you need most, whether fewer false alarms, more events or speed matters more to you, and what it should show or keep. Each answer adds or leaves out office_monitor.py flags such as --zones, --skeleton-model, --hands or --objects person, with a reason for each.',
    },
    {
      q: 'Does it send my answers anywhere?',
      a: 'No. The check runs entirely in your browser: your four answers become a command on the page, and nothing is sent to a server. You copy the command and run it yourself, on your own machine.',
    },
    {
      q: 'Is the command it gives me final?',
      a: 'Treat it as a starting point. It is built from the flags office_monitor.py accepts and the scored runs, but it has never seen your room. Run it with a window, watch the labels for a few minutes, and adjust: mark more doors, or try --objects person if phones are missed.',
    },
    {
      q: 'Why do entries and exits need marked doors?',
      a: 'On a live camera the frame-edge rule is off, so without door zones no enter or exit is ever logged. On recorded MEVA video, marked doors also scored far better than the frame edge. Marking takes one run of mark_zones.py per camera: drag a box around each door, including the floor in front.',
    },
    {
      q: 'Why does it suggest --every 3 on a slow machine?',
      a: 'On a laptop CPU the pose model is the slow part, and processing every 3rd frame instead of every 2nd gives it less to do. What that does to the scores has never been measured, so compare a short clip both ways before relying on it.',
    },
    {
      q: 'Which settings can it not choose for me?',
      a: 'Anything that depends on your room: where the doors and seats are, which camera index to open, and where to keep the results. Doors come from mark_zones.py, seats are typed into the zones file by hand, and --camera and --out take your own values.',
    },
  ],

  'how-it-works': [
    {
      q: 'Why rules instead of a trained model?',
      a: 'The posture, phone and computer rules need no training data: they are thresholds, mostly in torso lengths, readable in office/posture.py and office/activity.py. Two trained models are opt-in additions, --skeleton-model for sit down and stand up and --hands for phones. Everything else is stock: YOLO11n-pose, ByteTrack and the COCO YOLO11n object model.',
    },
    {
      q: 'Can I change a rule and re-score without re-running the model?',
      a: 'Yes. Run once with --save-tracks DIR to cache what the models saw per video: boxes, keypoints and detected objects, no images. Then --tracks DIR replays only the rules from that cache, in seconds instead of hours. The model is the slow part: about 85 s per MM-Office clip on a laptop CPU.',
    },
    {
      q: 'What is in events.db?',
      a: 'One table, events, with session, source, person, kind, label, start, end and duration. Kinds are appeared, posture, activity, conversation, left and change; change rows are the moments sit down, stand up, enter and exit, and conversation rows read "with P5". events.csv holds the same rows, and summary.csv adds up seconds per person for each posture and activity.',
    },
    {
      q: 'Why are new ids held back for 3 s?',
      a: `Most ids that die young are a chair or a coat detected for a few frames. An id writes nothing until it has existed 3 s (--confirm-s); then its events are released, backdated. On the MM-Office tuning split, counting events two cameras agreed on, this step cut false alarms from ${TUNING.steps[0].falseAlarms} to ${TUNING.steps[1].falseAlarms}.`,
    },
    {
      q: 'How is time measured?',
      a: 'Video files use video time, so a rerun gives the same timestamps. A live camera uses seconds since the run started. By default every 2nd frame is processed (--every 2), and the object detector looks about three times a second, remembering each object for 2 s.',
    },
    {
      q: 'Why does one person not show up twice?',
      a: 'A seated person often draws two boxes: the whole body, and the upper body above the desk. Any box lying at least 80% inside a higher-scoring one is dropped, so the timeline does not gain a phantom second person in the same chair.',
    },
  ],

  results: [
    {
      q: 'How is a detection counted as correct?',
      a: 'A moment such as sit down counts if it falls inside a labelled event of the same type, widened by 2 s on each side, and each label can be matched once. A phone activity counts if it overlaps a labelled one. Matching is by type and time, not by person, so in a crowded room one person\'s detection can be credited to another\'s label.',
    },
    {
      q: 'Were the rules tuned on the data they are scored on?',
      a: 'Partly. MM-Office was split once: rules were tuned on 22 recordings, frozen, then scored on the 66 held out. On MEVA the frozen rules were measured first, but door zones, seats, the call rule and the --hands setting were then compared and kept on the same 60 clips. The skeleton model is the exception: it never trained on those clips.',
    },
    {
      q: 'Why MEVA and MM-Office?',
      a: 'MM-Office has four cameras per recording and labels for sit down, stand up, enter and exit, but only at 320×240, where a phone is a few pixels. MEVA is public 1080p footage from high, fixed cameras; the two rooms used are a school cafeteria and a bus-station waiting room. Neither is your room, so expect your own results to differ.',
    },
    {
      q: 'Are there confidence ranges?',
      a: 'The scorers compute 95% ranges by resampling clips or recordings, but no range was recorded with the results, so this site shows none. For the seat comparison on sit down and stand up, the commit notes that the differences sit inside those ranges and are weak signals.',
    },
    {
      q: 'What has never been measured?',
      a: 'Posture durations and daily totals, the working activity, accuracy per person, the frame rate on a live webcam, the skeleton model running inside the live monitor, and phones found with the default whole-frame search. Treat anything built on those as unchecked.',
    },
    {
      q: 'How fast is it?',
      a: `At the earlier 640 px setting the pose model and tracker processed ${SPEED.officeT4.what}: about ${SPEED.officeT4.fps} fps, and on a laptop CPU the pose model took about 85 s per MM-Office clip. At today's 960 px default it takes about ${SPEED.laptopPose.ms} ms per 1080p frame on a laptop CPU, against ${SPEED.laptopPose.ms640} ms at 640 px. No live-webcam rate has been recorded; the monitor prints the frames per second for each video when it finishes.`,
    },
  ],

  privacy: [
    {
      q: 'Does it store video or images?',
      a: 'The room monitor, not unless you ask. By default it writes event rows and, while it runs, live/<name>.json with who is in view as body points (--no-live turns that off). --save-video keeps an annotated copy of each video, and --save-tracks keeps boxes and body keypoints per frame, never images. The door check-in, checkin.py, saves a whole camera frame for each unknown visitor in ../results/checkins/unknown/.',
    },
    {
      q: 'Can it tell who someone is?',
      a: 'Not the room monitor: office_monitor.py has no face recognition, and nothing links a person across videos. An id like P3 is a track number inside one video, and the same person gets a new id in another video or after a long gap. The separate door check-in, checkin.py, does recognise faces, but only of people enrolled on purpose, whose photos and face fingerprints stay in ../faces/, outside the repository.',
    },
    {
      q: 'What does --blur-faces cover?',
      a: 'The heads of detected people, in the live window and in saved video, wherever a nose, eye or ear keypoint is seen with confidence above 0.3. The blur is sized from the ear-to-ear distance or the box width. Someone the pose model misses is not blurred, so check a saved video before sharing it.',
    },
    {
      q: 'Who can open the dashboard?',
      a: 'Only this machine, by default: serve_dashboard.py listens on 127.0.0.1 and opens events.db read-only. A video you process from it goes only to the monitor here, and its copy in ../results/uploads/ is deleted once processed, unless the server was started with --keep-uploads. --host 0.0.0.0 offers the events, who is in view and the door names to your network, so use it only on a network you trust; processing videos then stays off unless you add --allow-uploads. A CSV opened in the dashboard never leaves the browser.',
    },
    {
      q: 'How do I delete what it recorded?',
      a: 'Delete the files. The log lives in the output folder, ../results/runs/ unless --out says otherwise: events.db, events.csv and summary.csv, plus any annotated videos. Track caches live wherever --save-tracks pointed. Event rows append under a session id and are never deleted by the monitor; a later run with the same name overwrites an annotated video or track cache.',
    },
    {
      q: 'Do I need to tell people about it?',
      a: 'Tell the people in the room, and check the rules where you run it. The monitor keeps little, but it still watches people, and what is required depends on where you are and why you are recording.',
    },
  ],

  about: [
    {
      q: 'How did a hand project become an office monitor?',
      a: 'In steps. The repository began in 2022 as a Python port of the EgoHands MATLAB toolkit, with a UNet hand-segmentation model. In September 2026 it became a real-time hand pipeline: detect, segment, 21 landmarks, track. In November 2026 the office monitor was added on its own branch, and the hand detector came back as evidence for phone use.',
    },
    {
      q: 'Is the hand pipeline still there?',
      a: `Yes. The main branch has the hand pipeline alone, documented in the README; run_pipeline.py runs all four stages at about ${SPEED.handM1.fps} fps end to end on an Apple M1 Pro. The ${BRANCH} branch has the hand pipeline and the office monitor.`,
    },
    {
      q: 'Which datasets were used, and for what?',
      a: 'MM-Office for tuning the rules and for the held-out score; MEVA for the 1080p test and for training the skeleton model; COCO through the stock YOLO11n and YOLO11n-pose models; and EgoHands, COCO-Hand-S and HaGRID for the hand detector.',
    },
    {
      q: 'Can I use it commercially?',
      a: 'Check each piece first. MM-Office, used for tuning and testing, is licensed for non-commercial research use, and MEVA trained the committed skeleton model. The README names Apache-2.0 for MediaPipe and BSD-3-Clause for SSDlite; COCO-Hand, HaGRID and EgoHands come under their own terms, and the Ultralytics library and YOLO11 weights have a licence of their own to check.',
    },
    {
      q: 'Who made the original toolkit and data?',
      a: 'EgoHands comes from Indiana University (Bambach, Lee, Crandall and Yu, ICCV 2015). The dataset accessors are a Python port of the university\'s MATLAB toolkit, originating from the shondle/EgoHands_Dataset repository. The Credits section of the README has the full citation.',
    },
  ],

  'get-started': [
    {
      q: 'Which branch do I need?',
      a: `The ${BRANCH} branch. The default branch, main, has only the hand pipeline; the office monitor, its evaluation scripts and mark_zones.py exist only on ${BRANCH}. Clone it with git clone -b ${BRANCH}.`,
    },
    {
      q: 'Why Python 3.11?',
      a: 'The README asks for 3.11 specifically. PyTorch publishes no wheels for 3.12 and later on this stack, and MediaPipe pins numpy below 2, which in turn fixes the OpenCV version. requirements.txt pins that whole set, and its comments say what breaks if you upgrade.',
    },
    {
      q: 'Why is Ultralytics installed separately?',
      a: 'It depends on opencv-python, which would overwrite the opencv-contrib-python the project needs. So it goes in with --no-deps, and its other dependencies are listed by hand, including lap, the solver ByteTrack needs. pip check then reports opencv-python missing; that is expected.',
    },
    {
      q: 'Do I need a GPU?',
      a: `No. The default --device auto picks a CUDA GPU or Apple's MPS when there is one, and the CPU otherwise. At the default 960 px the pose model takes about ${SPEED.laptopPose.ms} ms per 1080p frame on a laptop CPU (${SPEED.laptopPose.ms640} ms at the earlier 640 px). With the tracker it ran at about ${SPEED.officeT4.fps} fps on a Kaggle T4 GPU, at 640 px.`,
    },
    {
      q: 'Does it work with a live webcam?',
      a: 'Yes. It watches a webcam live and times events from the moment it starts. A live camera notes people appearing in the picture and leaving it, but logs no coming in or going out until you mark its doors with mark_zones.py and start it with --zones (stage 3). Run it with --show and press q in the window to stop; any other way loses summary.csv.',
    },
    {
      q: 'Can it combine several cameras?',
      a: 'No. Each camera or video is handled on its own. The dashboard can add cameras together or show them side by side, but it never matches a person from one camera to another. Early tuning runs counted an event when two of four cameras agreed, but the monitor itself does not combine cameras.',
    },
    {
      q: 'Where does the data go?',
      a: 'Into files on your computer: events.db, events.csv and summary.csv in ../results/runs/, plus live/<name>.json, who is in view right now, overwritten as it runs. No video is kept unless you ask. The event log is never sent anywhere, but Ultralytics, which runs the models, is set to send its own usage statistics, never images or events; yolo settings sync=False turns that off.',
    },
    {
      q: 'Where do the model files come from?',
      a: 'If models/yolo11n-pose.pt is missing, Ultralytics downloads the pose model on first run. The COCO object model yolo11n.pt, the hand detector checkpoints/hand_yolo.pt and the skeleton model models/skeleton_tcn.pt are committed to the repository.',
    },
    {
      q: 'How do I stop a live run without losing the summary?',
      a: 'Run with --show and press q or Esc in the window. That closes every open stretch and writes summary.csv. Ctrl+C skips both, although rows already closed stay in events.db. A run without --show has no window, so Ctrl+C is the only way to stop it.',
    },
  ],
};

/** The FAQ shown on /get-started/ (and in its FAQPage JSON-LD and llms-full.txt). "Who can open the
 *  dashboard?" belongs here, with the flags, rather than on the plain-language landing page (R2-7).
 *  The landing keeps the five questions a client asks first (2026-12-03, jury round 2); the
 *  webcam, several-cameras and where-the-data-goes questions moved here, into the Get started group. */
export const GET_STARTED_FAQ = [...FAQS['get-started'].slice(0, 7), ...FAQS['setup-check'].slice(0, 3), FAQS.privacy[3]];
