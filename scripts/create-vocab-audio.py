"""Render vocabulary narration with the Kokoro voices (see kokoro_voice.py, no network APIs).

Words:      public/media/vocab/w/<rank>.m4a   Samantha, from the transcription in the word list
Examples:   public/media/vocab/s/<rank>.m4a   Samantha / Daniel / Karen in turn
Level test: public/media/vocab/p/<n>.m4a      Daniel

A receipt records the text+voice each file was made from, so edited entries are
re-rendered and `--check` fails when audio is missing or stale. Synthesized speech,
not human recordings.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from kokoro_voice import engine_for, speak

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


TRANSCRIPTIONS = {
    f"w/{rank}": entry[1]
    for rank, entry in enumerate(json.loads((ROOT / "src/vocab/data/words.json").read_text()), 1)
}


def digest(text, voice, rate, ipa=None):
    return hashlib.sha256(json.dumps([text, voice, rate, ipa, engine_for(text)]).encode()).hexdigest()[:16]


def render(job):
    key, text, voice, rate = job
    if not isinstance(text, str) or not 1 <= len(text) <= 300 or any(ord(c) < 32 for c in text):
        raise ValueError("Unsafe narration text: " + key)
    target = OUT / (key + ".m4a")
    length = speak(text, voice, rate, target, ipa=TRANSCRIPTIONS.get(key), bitrate=48000)
    if not 0.4 <= length <= 30:
        raise ValueError("Invalid narration: " + key)
    return key, length, target.stat().st_size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--adopt-existing", action="store_true",
                        help="record existing files as current after an interrupted run with unchanged text")
    args = parser.parse_args()
    receipt = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {}
    wanted = {key: (text, voice, rate, digest(text, voice, rate, TRANSCRIPTIONS.get(key))) for key, text, voice, rate in jobs()}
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
    with ProcessPoolExecutor(max_workers=max(1, min(8, args.workers))) as pool:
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
