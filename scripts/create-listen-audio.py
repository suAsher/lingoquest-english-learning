"""Render listening-episode narration with local macOS voices (no network APIs).

public/media/listen/<story>/<episode>-<line>.m4a — each character keeps one voice.
Drill examples (p), situation samples (s), questions (q), answers (a), retellings (r)
and stage-check lines (c) sit beside them.
L1 episodes are read a little slower than L2. Synthesized speech, not human recordings.
A receipt records the text+voice+rate each file was made from; `--check` fails when
audio is missing or stale.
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
DATA = ROOT / "src/listen/data"
OUT = ROOT / "public/media/listen"
RECEIPT = ROOT / "scripts/listen-audio-receipt.json"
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
                    yield f"{sid}/p{n}-{pi}-{ei}", example["en"], narrators[(pi + ei) % 3], rate
                for si, situation in enumerate(drill["situations"]):
                    yield f"{sid}/s{n}-{pi}-{si}", situation["sample"], narrators[(pi + si + 1) % 3], rate
            for qi, item in enumerate(extra["speak"]):
                yield f"{sid}/q{n}-{qi}", item["qEn"], "Daniel", rate
                yield f"{sid}/a{n}-{qi}", item["sample"], "Samantha", rate
            yield f"{sid}/r{n}", extra["retell"]["sample"], "Karen", rate
        for check in extras["checks"]:
            for index, line in enumerate(check["lines"]):
                yield f'{sid}/c{int(check["after"])}-{index}', line["en"], voices[line["who"]], RATES[check["level"]]


def digest(text, voice, rate):
    return hashlib.sha256(json.dumps([text, voice, rate, "listen-aac-v1"]).encode()).hexdigest()[:16]


def seconds(path):
    info = subprocess.run(["/usr/bin/afinfo", str(path)], capture_output=True, text=True, check=True)
    match = re.search(r"estimated duration:\s*([0-9.]+) sec", info.stdout)
    return float(match.group(1)) if match else 0.0


def render(job):
    key, text, voice, rate = job
    if not isinstance(text, str) or not 1 <= len(text) <= 500 or any(ord(c) < 32 for c in text):
        raise ValueError("Unsafe narration text: " + key)
    target = OUT / (key + ".m4a")
    with tempfile.TemporaryDirectory(prefix="lingoquest-listen-") as folder:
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
                        "-b", "48000", "-c", "1", "-q", "127"], capture_output=True, text=True, check=True)
        length = seconds(encoded)
        if encoded.stat().st_size < 600 or not 0.1 <= length <= 60:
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
    args = parser.parse_args()
    receipt = json.loads(RECEIPT.read_text()) if RECEIPT.exists() else {}
    wanted = {key: (text, voice, rate, digest(text, voice, rate)) for key, text, voice, rate in jobs()}
    stale = [key for key, item in wanted.items()
             if receipt.get(key) != item[3] or not (OUT / (key + ".m4a")).is_file()]
    if args.check:
        if stale:
            raise SystemExit(f"{len(stale)} listening audio files are missing or stale, e.g. {stale[:5]}")
        print(f"Verified {len(wanted)} listening audio files.")
        return
    total_seconds = total_bytes = 0

    def save():
        RECEIPT.write_text(json.dumps({k: receipt[k] for k in sorted(wanted) if k in receipt}, indent=0) + "\n")

    with ThreadPoolExecutor(max_workers=max(1, min(8, args.workers))) as pool:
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
        if f"{path.parent.name}/{path.stem}" not in wanted:
            path.unlink()
    print(json.dumps({"rendered": len(stale), "files": len(wanted),
                      "seconds": round(total_seconds, 1), "bytes": total_bytes}))


if __name__ == "__main__":
    main()
