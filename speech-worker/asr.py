"""Reference-independent English transcription with conservative abstention.

Recognition confidence is decoder evidence, never a pronunciation score.
The caller must supply validated 16 kHz mono audio and serialize inference.
"""
from hashlib import sha256
from math import isfinite
from pathlib import Path

import numpy as np

SAMPLE_RATE = 16000
MAX_SECONDS = 30
MAX_NEW_TOKENS = 180
MODEL_REPOSITORY = "Systran/faster-whisper-base.en"
MODEL_REVISION = "3d3d5dee26484f91867d81cb899cfcf72b96be6c"
MODEL_ARTIFACTS = (
    ("model.bin", "2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef"),
    ("config.json", "f3bc3821e9fc76a27bae538e11ae5b677dcdd352b4600429ce7951d398569aeb"),
    ("tokenizer.json", "929c5252409436dce1b38a75d1abbcb5e132d170d8e324e4e04ed915fa2d22df"),
    ("vocabulary.txt", "ff77588746d3a2595d32ab5b69ffd7b95ce2441ac57533cb66fc3eb575a115cf"),
)


def verify_model_artifacts(model_path):
    root = Path(model_path)
    if not root.is_dir():
        raise ValueError("A local English ASR model directory is required")
    for name, expected_digest in MODEL_ARTIFACTS:
        digest = sha256()
        try:
            with (root / name).open("rb") as artifact:
                for block in iter(lambda: artifact.read(1024 * 1024), b""):
                    digest.update(block)
        except OSError as error:
            raise ValueError(f"ASR model artifact missing or unreadable: {name}") from error
        if digest.hexdigest() != expected_digest:
            raise ValueError(f"ASR model artifact checksum mismatch: {name}")


def validate_audio(audio):
    if not isinstance(audio, np.ndarray) or audio.ndim != 1:
        raise ValueError("Audio must be a mono numpy array at 16000 Hz")
    if not 0.2 * SAMPLE_RATE <= audio.size <= MAX_SECONDS * SAMPLE_RATE:
        raise ValueError("Audio duration must be between 0.2 and 30 seconds")
    if not np.issubdtype(audio.dtype, np.floating):
        raise ValueError("Audio samples must be normalized floating point")
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) > 1.0:
        raise ValueError("Audio contains invalid samples")
    return np.ascontiguousarray(audio, dtype=np.float32)


def speech_regions(audio):
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    return get_speech_timestamps(audio, VadOptions(
        threshold=0.5, min_speech_duration_ms=100,
        min_silence_duration_ms=400, speech_pad_ms=200,
    ))


def summarize_segments(segments, duration, speech_seconds):
    words = []
    tokens = sum(len(getattr(segment, "tokens", [])) for segment in segments)
    reliable = bool(segments) and tokens < MAX_NEW_TOKENS
    for segment in segments:
        if not segment.text.strip() or not segment.words:
            reliable = False
        evidence = [segment.avg_logprob, segment.no_speech_prob, segment.compression_ratio]
        if not all(isfinite(float(value)) for value in evidence):
            reliable = False
        elif segment.avg_logprob < -1.0 or segment.no_speech_prob >= 0.6 or segment.compression_ratio > 2.4:
            reliable = False
        for word in segment.words or []:
            evidence = [word.start, word.end, word.probability]
            if not all(isfinite(float(value)) for value in evidence):
                reliable = False
                continue
            if not (0 <= word.start < min(word.end, duration)
                    and word.end <= duration + 0.1 and 0 <= word.probability <= 1):
                reliable = False
                continue
            if word.word.strip():
                words.append({"text": word.word.strip(), "start": round(word.start, 3),
                              "end": round(min(word.end, duration), 3),
                              "confidence": round(word.probability, 4)})
    if not words or any(word["confidence"] < 0.2 for word in words):
        reliable = False
    if words and sum(word["confidence"] for word in words) / len(words) < 0.55:
        reliable = False
    return {"status": "recognized" if reliable else "uncertain",
            "text": " ".join(segment.text.strip() for segment in segments).strip(),
            "words": words, "speechSeconds": round(speech_seconds, 3),
            "durationSeconds": round(duration, 3)}


class EnglishAsr:
    def __init__(self, model_path, cpu_threads=2, model_factory=None, speech_detector=None):
        if model_factory is None:
            verify_model_artifacts(model_path)
            from faster_whisper import WhisperModel

            model_factory = WhisperModel
        self.model = model_factory(
            str(model_path), device="cpu", compute_type="int8",
            cpu_threads=cpu_threads, num_workers=1, local_files_only=True,
        )
        self.speech_detector = speech_detector or speech_regions

    def transcribe(self, audio):
        audio = validate_audio(audio)
        duration = audio.size / SAMPLE_RATE
        if float(np.sqrt(np.mean(audio * audio))) < 0.001:
            return self._no_speech(duration)
        regions = self.speech_detector(audio)
        if not regions:
            return self._no_speech(duration)
        # Padded VAD duration indicates presence, not a calibrated fluency measure.
        speech_seconds = sum(region["end"] - region["start"] for region in regions) / SAMPLE_RATE
        segments, _ = self.model.transcribe(
            audio, language="en", task="transcribe", beam_size=5, temperature=0,
            condition_on_previous_text=False, initial_prompt=None, hotwords=None,
            word_timestamps=True, vad_filter=False,
            no_speech_threshold=0.6, log_prob_threshold=-1.0,
            compression_ratio_threshold=2.4, hallucination_silence_threshold=1.0,
            max_new_tokens=MAX_NEW_TOKENS,
        )
        return summarize_segments(list(segments), duration, speech_seconds)

    @staticmethod
    def _no_speech(duration):
        return {"status": "no_speech", "text": "", "words": [],
                "speechSeconds": 0.0, "durationSeconds": round(duration, 3)}
