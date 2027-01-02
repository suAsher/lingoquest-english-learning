"""Render listening-episode narration with the Kokoro voices (see kokoro_voice.py, no network APIs).

public/media/listen/<story>/<episode>-<line>.m4a — each character keeps one voice.
Drill examples (p), situation samples (s), questions (q), answers (a), retellings (r)
and stage-check lines (c) sit beside them.
L1 episodes are read a little slower than L2. Synthesized speech, not human recordings.
A receipt records the text+voice+rate each file was made from; `--check` fails when
audio is missing or stale.
"""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from kokoro_voice import engine_for, speak

DATA = ROOT / "src/listen/data"
OUT = ROOT / "public/media/listen"
RECEIPT = ROOT / "scripts/listen-audio-receipt.json"
# A sentence that changes gets a new file ("take" in the story data). Apps already published
# carry the old sentence in their package and keep asking for the old file.
RETIRED = json.loads((ROOT / "scripts/retired-listen-audio.json").read_text())
VOICES = {"Samantha", "Karen", "Moira", "Tessa", "Daniel", "Rishi"}
RATES = {"L1": 145, "L2": 170, "L3": 185}


def jobs():
    for path in sorted(DATA.glob("*.json")):
        story = json.loads(path.read_text())
        if not re.fullmatch(r"[a-z]{3,12}", story["id"]) or story["id"] != path.stem:
            raise ValueError("Unsafe story id: " + path.name)
        voices = {item["id"]: item["voice"] for item in story["characters"]}
        for episode in story["episodes"]:
            for index, line in enumerate(episode["lines"]):
                voice = voices[line["who"]]
                if voice not in VOICES:
                    raise ValueError("Unknown voice: " + voice)
                yield f'{story["id"]}/{int(episode["n"])}-{index}', line["en"], voice, RATES[episode["level"]]
        extras_path = ROOT / "src/listen/extras" / path.name
        if not extras_path.exists():
            continue
        extras = json.loads(extras_path.read_text())
        sid = story["id"]
        narrators = ("Samantha", "Daniel", "Karen")
        for episode, extra in zip(story["episodes"], extras["episodes"]):
            n, rate = int(episode["n"]), RATES[episode["level"]]
            for pi, (pattern, drill) in enumerate(zip(episode["patterns"], extra["patterns"])):
                for ei, example in enumerate(pattern["examples"]):
                    take = f"v{example['take']}" if "take" in example else ""
                    yield f"{sid}/p{n}-{pi}-{ei}{take}", example["en"], narrators[(pi + ei) % 3], rate
                for si, situation in enumerate(drill["situations"]):
                    take = f"v{situation['take']}" if "take" in situation else ""
                    yield f"{sid}/s{n}-{pi}-{si}{take}", situation["sample"], narrators[(pi + si + 1) % 3], rate
            for qi, item in enumerate(extra["speak"]):
                yield f"{sid}/q{n}-{qi}", item["qEn"], "Daniel", rate
                yield f"{sid}/a{n}-{qi}", item["sample"], "Samantha", rate
            yield f"{sid}/r{n}", extra["retell"]["sample"], "Karen", rate
        for check in extras["checks"]:
            for index, line in enumerate(check["lines"]):
                yield f'{sid}/c{int(check["after"])}-{index}', line["en"], voices[line["who"]], RATES[check["level"]]


def digest(text, voice, rate):
    return hashlib.sha256(json.dumps([text, voice, rate, engine_for(text)]).encode()).hexdigest()[:16]


def render(job):
    key, text, voice, rate = job
    if not isinstance(text, str) or not 1 <= len(text) <= 600 or any(ord(c) < 32 for c in text):
        raise ValueError("Unsafe narration text: " + key)
    target = OUT / (key + ".m4a")
    length = speak(text, voice, rate, target)
    if not 0.4 <= length <= 60:
        raise ValueError("Invalid narration: " + key)
    return key, length, target.stat().st_size


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()
    receipt = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {}
    wanted = {key: (text, voice, rate, digest(text, voice, rate)) for key, text, voice, rate in jobs()}
    stale = [key for key, item in wanted.items()
             if receipt.get(key) != item[3] or not (OUT / (key + ".m4a")).is_file()]
    if args.check:
        gone = [key for key in RETIRED if not (OUT / (key + ".m4a")).is_file()]
        if gone:
            raise SystemExit(f"Published apps still need these files: {gone[:5]}")
        if stale:
            raise SystemExit(f"{len(stale)} listening audio files are missing or stale, e.g. {stale[:5]}")
        print(f"Verified {len(wanted)} listening audio files.")
        return
    total_seconds = total_bytes = 0

    def save():
        RECEIPT.write_text(json.dumps({k: receipt[k] for k in sorted(wanted) if k in receipt}, indent=0) + "\n")

    with ProcessPoolExecutor(max_workers=max(1, min(8, args.workers))) as pool:
        futures = [(key, pool.submit(render, (key, *wanted[key][:3]))) for key in stale]
        for count, (key, future) in enumerate(futures, 1):
            _, length, size = future.result()
            receipt[key] = wanted[key][3]
            total_seconds += length
            total_bytes += size
            if count % 50 == 0:
                save()
                print(count, "of", len(stale), flush=True)
    save()
    for path in OUT.glob("*/*.m4a"):
        if f"{path.parent.name}/{path.stem}" not in wanted and f"{path.parent.name}/{path.stem}" not in RETIRED:
            path.unlink()
    print(json.dumps({"rendered": len(stale), "files": len(wanted),
                      "seconds": round(total_seconds, 1), "bytes": total_bytes}))


if __name__ == "__main__":
    main()
