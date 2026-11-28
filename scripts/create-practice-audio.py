"""Create and verify offline AAC narration using macOS voices, without network APIs.

Run export-practice-audio.mjs first. Existing content-hashed files are decoded and
verified before reuse. New files are installed atomically only after validation.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import math
from pathlib import Path
import re
import subprocess
import struct
import tempfile

ROOT = Path(__file__).resolve().parent.parent


def duration(path):
    result = subprocess.run(["/usr/bin/afinfo", str(path)], capture_output=True, text=True, check=True)
    match = re.search(r"estimated duration:\s*([0-9.]+) sec", result.stdout)
    seconds = float(match.group(1)) if match else 0
    if not math.isfinite(seconds) or not 0.15 <= seconds <= 45:
        raise ValueError("Invalid narration duration: " + str(path))
    return seconds


def pcm_peak(path):
    """Read 16-bit PCM, including CoreAudio's WAVE_FORMAT_EXTENSIBLE wrapper."""
    raw = path.read_bytes()
    if raw[:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise ValueError("Decoder did not produce WAVE audio.")
    offset, pcm, bits = 12, b"", None
    while offset + 8 <= len(raw):
        tag = raw[offset:offset + 4]
        size = struct.unpack_from("<I", raw, offset + 4)[0]
        payload = raw[offset + 8:offset + 8 + size]
        if len(payload) != size:
            raise ValueError("Truncated decoded audio.")
        if tag == b"fmt " and size >= 16:
            encoding = struct.unpack_from("<H", payload)[0]
            bits = struct.unpack_from("<H", payload, 14)[0]
            if encoding not in {1, 65534}:
                raise ValueError("Decoder did not produce PCM.")
        if tag == b"data":
            pcm = payload
        offset += 8 + size + size % 2
    if bits != 16 or not pcm or len(pcm) % 2:
        raise ValueError("Invalid decoded PCM samples.")
    return max(abs(value[0]) for value in struct.iter_unpack("<h", pcm))


def verify(path, directory):
    if path.stat().st_size < 1000:
        raise ValueError("Audio is empty: " + str(path))
    seconds = duration(path)
    decoded = directory / "decoded.wav"
    subprocess.run(["/usr/bin/afconvert", str(path), str(decoded), "-f", "WAVE", "-d", "LEI16"],
                   capture_output=True, text=True, check=True)
    if decoded.stat().st_size < 1000:
        raise ValueError("Audio did not decode: " + str(path))
    if pcm_peak(decoded) < 100:
        raise ValueError("Narration contains no audible signal: " + str(path))
    return seconds


def validate_entry(entry, collection):
    ident = entry.get("id", "")
    if (collection not in {"practice", "conversation", "reader"}
            or not re.fullmatch(r"[a-f0-9]{24}", ident)
            or entry.get("voice") not in {"Samantha", "Daniel"}
            or entry.get("rate") != 150
            or not isinstance(entry.get("text"), str)
            or not 1 <= len(entry["text"]) <= 500
            or entry.get("url") != f"/media/{collection}/{ident}.m4a"):
        raise ValueError("Invalid narration entry.")


def render(entry, output, check_only, collection="practice"):
    validate_entry(entry, collection)
    ident = entry["id"]
    target = output / (ident + ".m4a")
    with tempfile.TemporaryDirectory(prefix="lingoquest-practice-") as temporary:
        folder = Path(temporary)
        if target.exists():
            seconds = verify(target, folder)
            return {"id": ident, "seconds": round(seconds, 3), "bytes": target.stat().st_size}
        if check_only:
            raise ValueError("Missing narration: " + str(target))
        script, aiff, encoded = folder / "script.txt", folder / "voice.aiff", folder / "voice.m4a"
        script.write_text(entry["text"], encoding="utf-8")
        subprocess.run(["/usr/bin/say", "-v", entry["voice"], "-r", str(entry["rate"]), "-f", str(script), "-o", str(aiff)],
                       capture_output=True, text=True, check=True)
        subprocess.run(["/usr/bin/afconvert", str(aiff), str(encoded), "-f", "m4af", "-d", "aac", "-b", "64000", "-q", "127"],
                       capture_output=True, text=True, check=True)
        seconds = verify(encoded, folder)
        with tempfile.NamedTemporaryFile(dir=output, prefix=".narration-", suffix=".m4a", delete=False) as staged:
            staged.write(encoded.read_bytes())
            staged_path = Path(staged.name)
        staged_path.replace(target)
        return {"id": ident, "seconds": round(seconds, 3), "bytes": target.stat().st_size}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=ROOT / "scripts/practice-audio-script.json")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--collection", choices=["practice", "conversation", "reader"], default="practice")
    args = parser.parse_args()
    manifest = json.loads(args.manifest.read_text())
    entries = manifest.get("entries")
    if not isinstance(entries, list) or not 1 <= len(entries) <= 2000:
        raise ValueError("Expected a bounded narration manifest.")
    if len({entry.get("id") for entry in entries}) != len(entries):
        raise ValueError("Duplicate narration hash.")
    output = ROOT / "public/media" / args.collection
    output.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=max(1, min(4, args.workers))) as executor:
        receipts = list(executor.map(lambda entry: render(entry, output, args.check, args.collection), entries))
    receipt = {"units": manifest["units"], "files": len(receipts),
               "seconds": round(sum(item["seconds"] for item in receipts), 2),
               "bytes": sum(item["bytes"] for item in receipts), "entries": receipts}
    (output / "verification.json").write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps({key: value for key, value in receipt.items() if key != "entries"}))


if __name__ == "__main__":
    main()
