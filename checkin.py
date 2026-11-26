"""
Face check-in / check-out at a door camera.

    python checkin.py enroll --name Ali                     # look at the webcam for ~5 s
    python checkin.py enroll --name Ali --images photos/ali  # or from photos, one face each
    python checkin.py list
    python checkin.py remove --name Ali
    python checkin.py run --show                            # webcam 0, live window
    python checkin.py run --video door.mp4 --away-s 600

Enrolled faces live OUTSIDE the repository (default ../faces/gallery.npz) so nobody's
face data is ever committed. Events are appended to ../results/checkins/checkins.csv,
with a snapshot of each unknown visitor in ../results/checkins/unknown/.

With one camera, check-out is inferred: someone not seen for --away-s seconds checked
out when last seen. A second camera facing the inside of the door would make it exact.
"""

import argparse
import csv
import time
from datetime import datetime, timedelta
from pathlib import Path

import cv2
import numpy as np

from office.faces import MATCH, MIN_FACE, Attendance, FaceEmbedder, FaceFinder, Gallery

GALLERY = Path("../faces/gallery.npz")
OUT = Path("../results/checkins")
ENROLL_SHOTS = 5        # fingerprints kept per person
ENROLL_GAP_S = 0.5      # between shots, so they differ a little in pose and expression


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--gallery", type=Path, default=GALLERY)
    sub = parser.add_subparsers(dest="command", required=True)
    enroll = sub.add_parser("enroll", help="add a person")
    enroll.add_argument("--name", required=True)
    enroll.add_argument("--camera", type=int, default=0)
    enroll.add_argument("--images", type=Path, help="folder of photos instead of the webcam")
    sub.add_parser("list", help="show enrolled people")
    remove = sub.add_parser("remove", help="delete a person")
    remove.add_argument("--name", required=True)
    run = sub.add_parser("run", help="watch the door")
    run.add_argument("--camera", type=int, default=0)
    run.add_argument("--video", type=Path)
    run.add_argument("--show", action="store_true")
    run.add_argument("--save-video", type=Path, metavar="MP4",
                     help="also write the annotated frames to this file")
    run.add_argument("--away-s", type=float, default=60.0,
                     help="not seen this long after check-in means checked out (60 s suits a demo)")
    run.add_argument("--threshold", type=float, default=MATCH)
    run.add_argument("--out", type=Path, default=OUT)
    return parser.parse_args()


def one_face(finder, image):
    """The single usable face in the image, or None (none, too small, or more than one)."""
    faces = [f for f in finder.find(image) if f.width >= MIN_FACE]
    return faces[0] if len(faces) == 1 else None


def enroll(args):
    finder, embedder, gallery = FaceFinder(), FaceEmbedder(), Gallery(args.gallery)
    vectors = []
    if args.images:
        for path in sorted(p for p in args.images.iterdir() if p.suffix.lower() in (".jpg", ".jpeg", ".png")):
            image = cv2.imread(str(path))
            face = one_face(finder, image) if image is not None else None
            if face is None:
                print(f"  skipped {path.name}: needs exactly one clear face")
                continue
            vectors.append(embedder.embed(image, [face])[0].embedding)
    else:
        cap = cv2.VideoCapture(args.camera)
        last = 0.0
        while len(vectors) < ENROLL_SHOTS:
            ok, frame = cap.read()
            if not ok:
                break
            face = one_face(finder, frame)
            now = time.perf_counter()
            if face is not None and now - last >= ENROLL_GAP_S:
                vectors.append(embedder.embed(frame, [face])[0].embedding)
                last = now
            view = frame.copy()
            if face is not None:
                cv2.rectangle(view, face.box[:2], face.box[2:], (0, 200, 0), 2)
            cv2.putText(view, f"Enrolling {args.name}: {len(vectors)}/{ENROLL_SHOTS}  (q to cancel)",
                        (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 200, 0), 2)
            cv2.imshow("enroll", view)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
        cap.release()
        cv2.destroyAllWindows()
    if not vectors:
        raise SystemExit("no usable face: nothing enrolled")
    vectors = np.array(vectors)
    # A shot that disagrees with the others is likely someone else or a bad frame.
    agreement = (vectors @ vectors.T).mean(axis=1)
    if len(vectors) > 2 and agreement.min() < 0.5:
        print(f"  warning: shots disagree (lowest mean similarity {agreement.min():.2f})")
    others = [(n, s) for n, s in (gallery.match(v, -1.0) for v in vectors) if n and n != args.name]
    if others and max(s for _, s in others) >= MATCH:
        name, sim = max(others, key=lambda x: x[1])
        print(f"  warning: this face also matches {name} ({sim:.2f})")
    gallery.add(args.name, vectors)
    gallery.save()
    print(f"enrolled {args.name}: {len(vectors)} shots ({len(gallery.people[args.name])} in total)")


def write(writer, file, started, event, source):
    when = started + timedelta(seconds=event.t)
    writer.writerow([when.isoformat(timespec="seconds"), event.name, event.kind,
                     f"{event.similarity:.2f}" if event.similarity else "", source])
    file.flush()
    print(f"{when:%H:%M:%S}  {event.kind:9s}  {event.name}", flush=True)


def run(args):
    gallery = Gallery(args.gallery)
    if not gallery.people:
        print("nobody enrolled yet: every face will be unknown")
    finder, embedder = FaceFinder(), FaceEmbedder()
    attendance = Attendance(away_s=args.away_s)
    source = str(args.video) if args.video else f"camera{args.camera}"
    cap = cv2.VideoCapture(str(args.video) if args.video else args.camera)
    if not cap.isOpened():
        raise SystemExit(f"could not open {source}")
    live = args.video is None
    if not live:
        # phone videos store "rotate 90" as a flag that this OpenCV build ignores by default,
        # and the face finder only finds upright faces
        cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    unknown_dir = args.out / "unknown"
    unknown_dir.mkdir(parents=True, exist_ok=True)
    log = args.out / "checkins.csv"
    new = not log.is_file()
    started, clock = datetime.now(), time.perf_counter()
    frames = 0
    video, recent = None, []        # annotated output; latest events shown on screen
    with open(log, "a", newline="") as file:
        writer = csv.writer(file)
        if new:
            writer.writerow(["time", "name", "event", "similarity", "source"])
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                frames += 1
                t = time.perf_counter() - clock if live else (frames - 1) / fps
                faces = embedder.embed(frame, finder.find(frame))
                matches = []
                for face in faces:
                    if face.embedding is None:
                        continue
                    face.name, face.similarity = gallery.match(face.embedding, args.threshold)
                    matches.append((face.name, face.similarity))
                for event in attendance.update(t, matches):
                    write(writer, file, started, event, source)
                    recent.append(f"{event.t:5.1f}s  {event.kind}  {event.name}")
                    if event.kind == "unknown":
                        stamp = (started + timedelta(seconds=event.t)).strftime("%Y%m%d-%H%M%S")
                        cv2.imwrite(str(unknown_dir / f"{stamp}.jpg"), frame)
                if args.show or args.save_video:
                    for face in faces:
                        known = face.name is not None
                        colour = (0, 200, 0) if known else (0, 0, 255)
                        label = (f"{face.name} {face.similarity:.2f}" if known else
                                 "too small" if face.embedding is None else f"unknown {face.similarity:.2f}")
                        cv2.rectangle(frame, face.box[:2], face.box[2:], colour, 2)
                        cv2.putText(frame, label, (face.box[0], face.box[1] - 8),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.7, colour, 2)
                    inside = sorted(n for n, s in attendance.seen.items() if s.present)
                    cv2.putText(frame, "in: " + (", ".join(inside) or "-"), (10, 30),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2)
                    for row, event in enumerate(recent[-3:]):
                        cv2.putText(frame, event, (10, 65 + 30 * row), cv2.FONT_HERSHEY_SIMPLEX,
                                    0.7, (0, 255, 255), 2)
                if args.save_video:
                    if video is None:
                        args.save_video.parent.mkdir(parents=True, exist_ok=True)
                        video = cv2.VideoWriter(str(args.save_video), cv2.VideoWriter_fourcc(*"mp4v"),
                                                fps if not live else 10.0, frame.shape[1::-1])
                    video.write(frame)
                if args.show:
                    cv2.imshow("check-in", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break
        finally:
            for event in attendance.close():
                write(writer, file, started, event, source)
            cap.release()
            if video is not None:
                video.release()
            cv2.destroyAllWindows()
    elapsed = time.perf_counter() - clock
    print(f"{frames} frames in {elapsed:.0f}s ({frames / max(elapsed, 1e-9):.1f} fps); log: {log}")


def main():
    args = parse_args()
    if args.command == "enroll":
        enroll(args)
    elif args.command == "list":
        gallery = Gallery(args.gallery)
        for name, vectors in sorted(gallery.people.items()):
            print(f"{name}: {len(vectors)} shots")
        if not gallery.people:
            print("nobody enrolled")
    elif args.command == "remove":
        gallery = Gallery(args.gallery)
        if not gallery.remove(args.name):
            raise SystemExit(f"{args.name} is not enrolled")
        gallery.save()
        print(f"removed {args.name}")
    else:
        run(args)


if __name__ == "__main__":
    main()
