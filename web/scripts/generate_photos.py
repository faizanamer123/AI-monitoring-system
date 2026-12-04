#!/usr/bin/env python3
"""Render the site's generated photos with OpenAI, from the prompts in meta/ASSETS.md.

    python3 web/scripts/generate_photos.py --out <dir> [--only hero-office,cap-posture] [--jobs 3]

The API key is read from the OPENAI_API_KEY environment variable or, failing that, from an
env file (env/.env or .env at the repository root). It stays inside this process: it is
never printed, logged, written to the metadata or passed on a command line, and any key
fragment in an API error message is redacted before printing.

A section may name a **Reference:** image (a PNG under web/): it is sent with the prompt to the
edits endpoint, so the new picture is drawn from the same room, light and people (the "one
office" set uses the hero's office this way).

Each image is saved as <slug>.png with <slug>.json beside it (prompt, model, size, time):
gpt-image-1 has no seeds, so the metadata is the record of how an image was made. Review
every image (hands, text, faces) before copying it to web/src/assets/photos/.
Standard library only.
"""
from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
ROOT = WEB.parent
ASSETS = WEB / "meta" / "ASSETS.md"
API = "https://api.openai.com/v1/images/generations"
EDITS_API = "https://api.openai.com/v1/images/edits"
MODELS_API = "https://api.openai.com/v1/models"
SIZES = {"1536×1024": "1536x1024", "1024×1536": "1024x1536", "1024×1024": "1024x1024"}


def load_key() -> str:
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if key:
        return key
    for path in (ROOT / "env" / ".env", ROOT / ".env", WEB / ".env"):
        if not path.is_file():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*(?:export\s+)?OPENAI_API_KEY\s*=\s*(.*)$", line)
            if m:
                value = m.group(1).strip().strip("'\"")
                if value:
                    return value
    sys.exit("OPENAI_API_KEY not found in the environment or in env/.env / .env")


def redact(text: str) -> str:
    return re.sub(r"sk-[A-Za-z0-9_\-*]{4,}", "sk-[redacted]", text)


def image_models(key: str) -> list[str]:
    """The image models this key may use (GET /v1/models), best first."""
    req = urllib.request.Request(MODELS_API, headers={"Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            ids = [m["id"] for m in json.load(res).get("data", [])]
    except urllib.error.HTTPError as err:
        sys.exit(f"could not list models: HTTP {err.code}")
    except urllib.error.URLError as err:
        sys.exit(f"could not list models: {redact(str(err.reason))}")
    gpt = [i for i in ids if i.startswith("gpt-image")]
    # newest full model first, mini variants after it, then DALL-E 3
    # version from the name only (a date suffix is not a version); plain models before named
    # variants (e.g. "-flare"), minis last
    version = lambda i: tuple(int(n) for n in (re.match(r"gpt-image-(\d+(?:\.\d+)?)", i) or [None, "0"])[1].split("."))
    variant = lambda i: bool(re.search(r"-(?!\d{4}-\d{2}-\d{2}$)[a-z]+", i[len("gpt-image-"):]))
    gpt.sort(key=version, reverse=True)
    gpt.sort(key=lambda i: ("mini" in i, variant(i)))
    return gpt + [i for i in ("dall-e-3",) if i in ids]


def request_body(model: str, slot: dict, quality: str) -> dict:
    """gpt-image-* takes 1536x1024 / 1024x1536 and low|medium|high; DALL-E 3 has its own sizes."""
    if model.startswith("dall-e-3"):
        size = {"1536x1024": "1792x1024", "1024x1536": "1024x1792"}.get(slot["size"], "1024x1024")
        return {"model": model, "prompt": slot["prompt"][:3900], "size": size,
                "quality": "hd" if quality == "high" else "standard", "n": 1, "response_format": "b64_json"}
    return {"model": model, "prompt": slot["prompt"], "size": slot["size"], "quality": quality, "n": 1}


def slots() -> list[dict]:
    """Every '### NAME' section of ASSETS.md with a File, a Render size and a Prompt block."""
    out = []
    for section in re.split(r"\n### ", ASSETS.read_text(encoding="utf-8"))[1:]:
        file = re.search(r"\*\*File:\*\*\s*`src/assets/photos/([a-z0-9-]+)\.png`", section)
        size = re.search(r"\*\*Render:\*\*\s*(\d+×\d+)", section)
        prompt = re.search(r"\*\*Prompt:\*\*\s*\n\s*```\n(.*?)\n\s*```", section, re.S)
        reference = re.search(r"\*\*Reference:\*\*\s*`([^`]+\.png)`", section)
        if file and size and prompt:
            text = " ".join(line.strip() for line in prompt.group(1).splitlines() if line.strip())
            out.append({"slug": file.group(1), "size": SIZES[size.group(1)], "prompt": text,
                        "reference": WEB / reference.group(1) if reference else None})
    return out


def multipart(fields: dict, files: list[tuple[str, Path]]) -> tuple[bytes, str]:
    """A multipart/form-data body (standard library only)."""
    boundary = "roomlog-" + secrets.token_hex(12)
    out = bytearray()
    for name, value in fields.items():
        out += f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode()
    for name, path in files:
        mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        out += (f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"; filename="{path.name}"\r\n'
                f"Content-Type: {mime}\r\n\r\n").encode() + path.read_bytes() + b"\r\n"
    out += f"--{boundary}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={boundary}"


def render(slot: dict, key: str, out: Path, model: str, quality: str) -> str:
    reference = slot.get("reference")
    if reference is not None and not model.startswith("dall-e"):
        if not reference.is_file():
            return f"FAIL {slot['slug']}: the reference image {reference} is missing"
        fields = {k: v for k, v in request_body(model, slot, quality).items()}
        body, kind = multipart(fields, [("image", reference)])
        req = urllib.request.Request(EDITS_API, data=body, method="POST", headers={
            "Authorization": f"Bearer {key}", "Content-Type": kind})
    else:
        body = json.dumps(request_body(model, slot, quality)).encode()
        req = urllib.request.Request(API, data=body, method="POST", headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
    started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600) as res:
            data = json.load(res)
    except urllib.error.HTTPError as err:
        detail = err.read().decode("utf-8", "replace")
        try:
            detail = json.loads(detail)["error"]["message"]
        except (ValueError, KeyError, TypeError):
            pass
        hint = " (run with --models to see the image models your key can use)" if "does not exist" in str(detail) else ""
        return f"FAIL {slot['slug']}: HTTP {err.code}: {redact(str(detail))[:400]}{hint}"
    except urllib.error.URLError as err:
        return f"FAIL {slot['slug']}: {redact(str(err.reason))}"
    item = data["data"][0]
    png = out / f"{slot['slug']}.png"
    png.write_bytes(base64.b64decode(item["b64_json"]))
    meta = {"slug": slot["slug"], "model": model, "size": request_body(model, slot, quality)["size"], "quality": quality,
            "prompt": slot["prompt"], "revised_prompt": item.get("revised_prompt"),
            "reference": str(slot["reference"].relative_to(WEB)) if slot.get("reference") else None,
            "created": time.strftime("%Y-%m-%dT%H:%M:%S"), "seconds": round(time.time() - started, 1)}
    (out / f"{slot['slug']}.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return f"ok   {slot['slug']}: {png} ({png.stat().st_size // 1024} KB, {meta['seconds']} s)"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=WEB / "meta" / "photos-source", help="folder for the rendered PNGs and metadata")
    ap.add_argument("--only", default="", help="comma-separated slugs (default: all in ASSETS.md)")
    # every photo on the site was rendered with this model; keep it so a re-render matches the set
    ap.add_argument("--model", default="gpt-image-2-2026-04-21", help="an image model id (default: the one the site's photos used), or 'auto'")
    ap.add_argument("--models", action="store_true", help="list the image models your key can use and exit")
    ap.add_argument("--quality", default="high", choices=["low", "medium", "high"])
    ap.add_argument("--jobs", type=int, default=3)
    ap.add_argument("--list", action="store_true", help="list the slots and exit (no API call)")
    args = ap.parse_args()

    todo = slots()
    if args.only:
        wanted = {s.strip() for s in args.only.split(",")}
        todo = [s for s in todo if s["slug"] in wanted]
    if args.list or not todo:
        for s in todo:
            print(f"{s['slug']:20} {s['size']}  {len(s['prompt'])} chars")
        if not todo:
            sys.exit("no matching slots in ASSETS.md")
        return
    key = load_key()
    if args.models or args.model == "auto":
        available = image_models(key)
        print("image models this key lists: " + (", ".join(available) or "none"))
        if args.models:
            return
        if not available:
            sys.exit("no image models available to this key: check the project's model access "
                     "(OpenAI dashboard > the key's project > limits / allowed models) or use another key")
        candidates = available
    else:
        candidates = [args.model]
    args.out.mkdir(parents=True, exist_ok=True)

    # the first image doubles as a probe: a model the key lists can still be refused, so try
    # each candidate in turn until one renders, then use that one for the rest
    first, rest = todo[0], todo[1:]
    model = None
    for candidate in candidates:
        print(f"trying {candidate} on {first['slug']} ...", flush=True)
        line = render(first, key, args.out, candidate, args.quality)
        print(line, flush=True)
        if line.startswith("ok"):
            model = candidate
            break
    if model is None:
        sys.exit("no model rendered an image. Check the messages above; often the project needs "
                 "image-model access or the organization needs verifying in the OpenAI dashboard.")
    if rest:
        print(f"rendering {len(rest)} more image(s) with {model}, quality {args.quality}, into {args.out}")
        with ThreadPoolExecutor(max_workers=max(1, args.jobs)) as pool:
            for line in pool.map(lambda s: render(s, key, args.out, model, args.quality), rest):
                print(line, flush=True)


if __name__ == "__main__":
    main()
