#!/usr/bin/env python3
"""Run real-model ASR probes; synthetic speech is not an accent-quality benchmark."""
import argparse
import json
from pathlib import Path
import resource
import sys
import time
import wave

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "speech-worker"))

from asr import EnglishAsr


def load_wav(path):
    with wave.open(str(path), "rb") as source:
        if (source.getnchannels(), source.getsampwidth(), source.getframerate()) != (1, 2, 16000):
            raise ValueError("Probe requires 16000 Hz mono PCM16 WAV")
        return np.frombuffer(source.readframes(source.getnframes()), dtype="<i2").astype(np.float32) / 32768


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--threads", type=int, default=2)
    args = parser.parse_args()
    started = time.monotonic()
    engine = EnglishAsr(args.model, cpu_threads=args.threads)
    print(json.dumps({"loadSeconds": round(time.monotonic() - started, 3)}), flush=True)
    for fixture in json.loads(args.manifest.read_text()):
        audio = load_wav(args.manifest.parent / fixture["file"])
        started = time.monotonic()
        result = engine.transcribe(audio)
        # Ground truth is used only after independent decoding, never as a prompt.
        peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        peak_mib = peak / (1024 * 1024 if sys.platform == "darwin" else 1024)
        print(json.dumps({"fixture": fixture["file"], "spoken": fixture.get("spoken"),
                          "elapsedSeconds": round(time.monotonic() - started, 3),
                          "peakRssMiB": round(peak_mib, 1), **result}), flush=True)


if __name__ == "__main__":
    main()
