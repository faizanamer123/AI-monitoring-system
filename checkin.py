"""
Face check-in / check-out at a door camera.

    python checkin.py enroll --name Ali                     # look at the webcam for ~5 s
    python checkin.py enroll --name Ali --images photos/ali  # or from photos
    python checkin.py list
    python checkin.py remove --name Ali
    python checkin.py rebuild                               # after adding photos by hand
    python checkin.py run --show                            # webcam 0, live window
    python checkin.py run --video door.mp4 --away-s 600 --save-video out.mp4
    python checkin.py --model buffalo_l run ...             # the larger face models

Everything about enrolled people lives OUTSIDE the repository, in ../faces/, so nobody's
face data is ever committed:
    photos/<name>/          the master copy: every photo or webcam shot of that person
    gallery_<model>.npz     fingerprints made from those photos, one file per model pack
Fingerprints from one model pack cannot be compared with another's, so the gallery is
rebuilt from the photos whenever they change or a different --model is used.
To add photos of someone, copy them into photos/<name>/ and run `rebuild`.

Events are appended to ../results/checkins/checkins.csv, with a snapshot of each unknown
visitor in ../results/checkins/unknown/.

With one camera, check-out is inferred: someone not seen for --away-s seconds checked
out when last seen. A second camera facing the inside of the door would make it exact.
"""

import argparse
import csv
import shutil
import time
from datetime import datetime, timedelta
from pathlib import Path

import cv2
import numpy as np

from office.faces import (DEFAULT_PACK, MATCH, MIN_FACE, PACKS, Attendance, FaceEmbedder,
                          FaceFinder, FaceTracks, Gallery)

FACES = Path("../faces")
OUT = Path("../results/checkins")
IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".bmp", ".webp")
ENROLL_SHOTS = 5        # webcam shots taken per enrolment
ENROLL_GAP_S = 0.5      # between shots, so they differ a little in pose and expression
CLEARLY_LARGEST = 1.5   # in a photo with several faces, use the largest if this much wider


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", choices=sorted(PACKS), default=DEFAULT_PACK)
    parser.add_argument("--faces", type=Path, default=FACES,
                        help="folder holding photos/ and the galleries")
    sub = parser.add_subparsers(dest="command", required=True)
    enroll = sub.add_parser("enroll", help="add a person, or more photos of them")
    enroll.add_argument("--name", required=True)
    enroll.add_argument("--camera", type=int, default=0)
    enroll.add_argument("--images", type=Path, help="folder of photos instead of the webcam")
    sub.add_parser("list", help="show enrolled people")
    remove = sub.add_parser("remove", help="delete a person: their photos and fingerprints")
    remove.add_argument("--name", required=True)
    sub.add_parser("rebuild", help="remake the gallery from photos/ for --model")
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
    args = parser.parse_args()
    args.photos = args.faces / "photos"
    args.gallery = args.faces / f"gallery_{args.model}.npz"
    return args


def main_face(finder, image):
    """The face to enrol from a photo: the only usable one, or one clearly larger than the
    rest (a group photo). None when there is no usable face or no clear choice."""
    faces = sorted((f for f in finder.find(image) if f.width >= MIN_FACE),
                   key=lambda f: f.width, reverse=True)
    if len(faces) == 1 or (len(faces) > 1 and faces[0].width >= CLEARLY_LARGEST * faces[1].width):
        return faces[0]
    return None


def photos_of(folder):
    return sorted(p for p in folder.iterdir() if p.suffix.lower() in IMAGE_TYPES) if folder.is_dir() else []


def fingerprints(finder, embedder, paths):
    """One fingerprint per usable photo; the unusable ones are reported and skipped."""
    vectors = []
    for path in paths:
        image = cv2.imdecode(np.fromfile(str(path), np.uint8), cv2.IMREAD_COLOR)
        face = main_face(finder, image) if image is not None else None
        if face is None:
            print(f"  skipped {path.name}: no single clear face")
            continue
        vectors.append(embedder.embed(image, [face])[0].embedding)
    return np.array(vectors, np.float32).reshape(-1, 512)


def check_shots(name, vectors, gallery):
    """Warn about shots that disagree with each other, or that look like someone else."""
    if len(vectors) > 2:
        agreement = (vectors @ vectors.T).mean(axis=1)
        if agreement.min() < 0.5:
            print(f"  warning: {name}'s photos disagree (lowest mean similarity "
                  f"{agreement.min():.2f}); check they are all the same person")
    for other, theirs in gallery.people.items():
        if other != name and len(vectors) and (vectors @ theirs.T).max() >= MATCH:
            print(f"  warning: {name} also matches {other} ({(vectors @ theirs.T).max():.2f})")


def webcam_shots(args, finder, folder):
    """Save ENROLL_SHOTS face crops from the webcam into the person's photo folder."""
    cap = cv2.VideoCapture(args.camera)
    stamp, saved, last = datetime.now().strftime("%Y%m%d-%H%M%S"), 0, 0.0
    while saved < ENROLL_SHOTS:
        ok, frame = cap.read()
        if not ok:
            break
        face = main_face(finder, frame)
        now = time.perf_counter()
        if face is not None and now - last >= ENROLL_GAP_S:
            x1, y1, x2, y2 = face.box
            m = face.width            # keep the face's surroundings, for alignment
            crop = frame[max(y1 - m, 0):y2 + m, max(x1 - m, 0):x2 + m]
            folder.mkdir(parents=True, exist_ok=True)
            cv2.imwrite(str(folder / f"webcam_{stamp}_{saved + 1}.jpg"), crop)
            saved, last = saved + 1, now
        view = frame.copy()
        if face is not None:
            cv2.rectangle(view, face.box[:2], face.box[2:], (0, 200, 0), 2)
        cv2.putText(view, f"Enrolling {args.name}: {saved}/{ENROLL_SHOTS}  (q to cancel)",
                    (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 200, 0), 2)
        cv2.imshow("enroll", view)
        if cv2.waitKey(1) & 0xFF == ord("q"):
            break
    cap.release()
    cv2.destroyAllWindows()
    return saved


def enroll(args):
    finder, embedder, gallery = FaceFinder(args.model), FaceEmbedder(args.model), Gallery(args.gallery)
    folder = args.photos / args.name
    if args.images:
        added = 0
        for path in photos_of(args.images):
            target = folder / path.name
            if path.resolve() != target.resolve():
                folder.mkdir(parents=True, exist_ok=True)
                shutil.copy2(path, target)
            added += 1
        print(f"{added} photos in {folder}")
    elif not webcam_shots(args, finder, folder):
        raise SystemExit("no usable face: nothing enrolled")
    vectors = fingerprints(finder, embedder, photos_of(folder))
    if not len(vectors):
        raise SystemExit(f"no usable face in {folder}: nothing enrolled")
    check_shots(args.name, vectors, gallery)
    gallery.remove(args.name)
    gallery.add(args.name, vectors)
    gallery.save()
    print(f"enrolled {args.name} for {args.model}: {len(vectors)} usable photos")


def rebuild(args):
    finder, embedder = FaceFinder(args.model), FaceEmbedder(args.model)
    gallery = Gallery(args.gallery)
    gallery.people = {}
    people = sorted(p for p in args.photos.iterdir() if p.is_dir()) if args.photos.is_dir() else []
    for folder in people:
        vectors = fingerprints(finder, embedder, photos_of(folder))
        if len(vectors):
            gallery.add(folder.name, vectors)
            print(f"{folder.name}: {len(vectors)} usable photos")
        else:
            print(f"{folder.name}: no usable photos, left out")
    for name, vectors in gallery.people.items():
        check_shots(name, vectors, gallery)
    gallery.save()
    print(f"gallery for {args.model}: {len(gallery.people)} people -> {args.gallery}")


def write(writer, file, started, event, source):
    when = started + timedelta(seconds=event.t)
    writer.writerow([when.isoformat(timespec="seconds"), f"{event.t:.1f}", event.name, event.kind,
                     f"{event.similarity:.2f}" if event.similarity else "", source])
    file.flush()
    print(f"{when:%H:%M:%S}  {event.kind:9s}  {event.name}", flush=True)


def run(args):
    gallery = Gallery(args.gallery)
    if not gallery.people:
        hint = (f" for {args.model}; run `checkin.py --model {args.model} rebuild`"
                if args.photos.is_dir() and any(args.photos.iterdir()) else "")
        print(f"nobody enrolled{hint}: every face will be unknown")
    finder, embedder = FaceFinder(args.model), FaceEmbedder(args.model)
    tracks, attendance = FaceTracks(), Attendance(away_s=args.away_s)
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
            # seconds: since the run started (live) or into the video
            writer.writerow(["time", "seconds", "name", "event", "similarity", "source"])
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    break
                frames += 1
                t = time.perf_counter() - clock if live else (frames - 1) / fps
                faces = finder.find(frame)
                seen = tracks.assign(t, faces)
                # fingerprint only faces whose identity is open or due a recheck
                due = [f for f in faces if f.width >= MIN_FACE and tracks.needs_check(f.track, t)]
                for face in embedder.embed(frame, due):
                    face.name, face.similarity = gallery.match(face.embedding, args.threshold)
                    tracks.record(face.track, t, face.name, face.similarity)
                for event in attendance.update(t, seen):
                    write(writer, file, started, event, source)
                    recent.append(f"{event.t:5.1f}s  {event.kind}  {event.name}")
                    if event.kind == "unknown":
                        stamp = (started + timedelta(seconds=event.t)).strftime("%Y%m%d-%H%M%S")
                        cv2.imwrite(str(unknown_dir / f"{stamp}.jpg"), frame)
                if args.show or args.save_video:
                    for face in faces:
                        track = face.track
                        colour = ((0, 200, 0) if track.name else (0, 0, 255) if track.unknown
                                  else (0, 200, 255))
                        who = (track.name or ("unknown" if track.unknown else
                                              "too small" if face.width < MIN_FACE else "?"))
                        label = f"#{track.id} {who}" + (f" {track.best:.2f}" if track.checks else "")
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
        folders = sorted(p for p in args.photos.iterdir() if p.is_dir()) if args.photos.is_dir() else []
        for folder in folders:
            vectors = gallery.people.get(folder.name)
            state = f"{len(vectors)} in the {args.model} gallery" if vectors is not None else \
                f"not in the {args.model} gallery: run rebuild"
            print(f"{folder.name}: {len(photos_of(folder))} photos, {state}")
        if not folders:
            print("nobody enrolled")
    elif args.command == "remove":
        folder = args.photos / args.name
        found = folder.is_dir()
        if found:
            shutil.rmtree(folder)
        for path in sorted(args.faces.glob("gallery_*.npz")):
            gallery = Gallery(path)
            if gallery.remove(args.name):
                gallery.save()
                found = True
        if not found:
            raise SystemExit(f"{args.name} is not enrolled")
        print(f"removed {args.name}: photos and fingerprints for every model")
    elif args.command == "rebuild":
        rebuild(args)
    else:
        run(args)


if __name__ == "__main__":
    main()
