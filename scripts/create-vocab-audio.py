"""Render vocabulary narration with local macOS voices (no network APIs).

Words:      public/media/vocab/w/<rank>.m4a   Samantha
Examples:   public/media/vocab/s/<rank>.m4a   Samantha / Daniel / Karen in turn
Level test: public/media/vocab/p/<n>.m4a      Daniel

A receipt records the text+voice each file was made from, so edited entries are
re-rendered and `--check` fails when audio is missing or stale. Synthesized speech,
not human recordings.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/media/vocab"
RECEIPT = ROOT / "scripts/vocab-content/audio-receipt.json"
EXAMPLE_VOICES = ("Samantha", "Daniel", "Karen")


def jobs():
    words = json.loads((ROOT / "scripts/vocab-content/words-source.json").read_text())
    lines = json.loads((ROOT / "scripts/vocab-content/placement-lines.json").read_text())
    for entry in words:
        rank = entry["r"]
        yield f"w/{rank}", entry["w"], "Samantha", 140
        yield f"s/{rank}", entry["ex"], EXAMPLE_VOICES[rank % 3], 150
    for index, line in enumerate(lines, 1):
        yield f"p/{index}", line, "Daniel", 150


def digest(text, voice, rate):
    return hashlib.sha256(json.dumps([text, voice, rate, "vocab-aac-v1"]).encode()).hexdigest()[:16]


def seconds(path):
    info = subprocess.run(["/usr/bin/afinfo", str(path)], capture_output=True, text=True, check=True)
    match = re.search(r"estimated duration:\s*([0-9.]+) sec", info.stdout)
    return float(match.group(1)) if match else 0.0


def render(job):
    key, text, voice, rate = job
    if not isinstance(text, str) or not 1 <= len(text) <= 300 or any(ord(c) < 32 for c in text):
        raise ValueError("Unsafe narration text: " + key)
    target = OUT / (key + ".m4a")
    with tempfile.TemporaryDirectory(prefix="lingoquest-vocab-") as folder:
        script, aiff, encoded = Path(folder) / "t.txt", Path(folder) / "v.aiff", Path(folder) / "v.m4a"
        script.write_text(text, encoding="utf-8")
        # The system synthesizer occasionally hangs on one utterance: time out and retry.
        for attempt in range(3):
            try:
                subprocess.run(["/usr/bin/say", "-v", voice, "-r", str(rate), "-f", str(script), "-o", str(aiff)],
                               capture_output=True, text=True, check=True, timeout=45)
                break
            except subprocess.TimeoutExpired:
                if attempt == 2:
                    raise
        subprocess.run(["/usr/bin/afconvert", str(aiff), str(encoded), "-f", "m4af", "-d", "aac",
                        "-b", "32000", "-c", "1", "-q", "127"], capture_output=True, text=True, check=True)
        length = seconds(encoded)
        if encoded.stat().st_size < 600 or not 0.1 <= length <= 30:
            raise ValueError("Invalid narration: " + key)
        target.parent.mkdir(parents=True, exist_ok=True)
        staged = target.with_suffix(".tmp")
        staged.write_bytes(encoded.read_bytes())
        staged.replace(target)
    return key, length, target.stat().st_size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--adopt-existing", action="store_true",
                        help="record existing files as current after an interrupted run with unchanged text")
    args = parser.parse_args()
    receipt = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {}
    wanted = {key: (text, voice, rate, digest(text, voice, rate)) for key, text, voice, rate in jobs()}
    if args.adopt_existing:
        for key, item in wanted.items():
            path = OUT / (key + ".m4a")
            if key not in receipt and path.is_file() and path.stat().st_size >= 600:
                receipt[key] = item[3]
    stale = [key for key, item in wanted.items()
             if receipt.get(key) != item[3] or not (OUT / (key + ".m4a")).is_file()
             or (OUT / (key + ".m4a")).stat().st_size < 600]
    if args.check:
        if stale:
            raise SystemExit(f"{len(stale)} vocabulary audio files are missing or stale, e.g. {stale[:5]}")
        print(f"Verified {len(wanted)} vocabulary audio files.")
        return
    todo = [(key, *wanted[key][:3]) for key in stale]
    total_seconds = total_bytes = 0
    with ThreadPoolExecutor(max_workers=max(1, min(8, args.workers))) as pool:
        for count, (key, length, size) in enumerate(pool.map(render, todo), 1):
            receipt[key] = wanted[key][3]
            total_seconds += length
            total_bytes += size
            if count % 100 == 0:
                RECEIPT.write_text(json.dumps(receipt, sort_keys=True) + "\n")
                print(count, "of", len(todo), flush=True)
    receipt = {key: receipt[key] for key in wanted if key in receipt}
    RECEIPT.write_text(json.dumps(receipt, sort_keys=True) + "\n")
    for folder in ("w", "s", "p"):
        for path in (OUT / folder).glob("*.m4a"):
            if f"{folder}/{path.stem}" not in wanted:
                path.unlink()
    print(json.dumps({"rendered": len(todo), "files": len(wanted),
                      "seconds": round(total_seconds, 1), "bytes": total_bytes}))


if __name__ == "__main__":
    main()
