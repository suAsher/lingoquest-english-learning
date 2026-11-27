"""Boundary tests for independent English recognition (not pronunciation scoring)."""
import hashlib
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np

import asr


def segment(text="Hello.", confidence=0.9, **updates):
    return SimpleNamespace(**{
        "text": text, "avg_logprob": -0.2, "no_speech_prob": 0.01,
        "compression_ratio": 1.0,
        "words": [SimpleNamespace(word=text, start=0.2, end=0.6, probability=confidence)],
        **updates,
    })


class IndependentRecognitionTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.decoded = [segment()]

        def transcribe(audio, **options):
            self.calls.append(options)
            return iter(self.decoded), SimpleNamespace(duration_after_vad=0.5)

        self.engine = asr.EnglishAsr(
            "test-model", model_factory=lambda *a, **kw: SimpleNamespace(transcribe=transcribe),
            speech_detector=lambda audio: [{"start": 1000, "end": 10000}],
        )
        self.audio = np.full(16000, 0.03, dtype=np.float32)

    def test_recognizes_without_reference_prompt_or_hotwords(self):
        result = self.engine.transcribe(self.audio)
        self.assertEqual(result["status"], "recognized")
        self.assertEqual(result["text"], "Hello.")
        self.assertEqual(result["words"][0]["confidence"], 0.9)
        self.assertIsNone(self.calls[0].get("initial_prompt"))
        self.assertIsNone(self.calls[0].get("hotwords"))
        self.assertFalse(self.calls[0]["condition_on_previous_text"])
        self.assertEqual(self.calls[0]["language"], "en")

    def test_silence_never_runs_decoder(self):
        self.assertEqual(self.engine.transcribe(np.zeros(16000, dtype=np.float32))["status"], "no_speech")
        self.assertEqual(self.calls, [])

    def test_vad_rejected_sound_never_runs_decoder(self):
        self.engine.speech_detector = lambda audio: []
        self.assertEqual(self.engine.transcribe(self.audio)["status"], "no_speech")
        self.assertEqual(self.calls, [])

    def test_low_confidence_is_uncertain_not_wrong_or_correct(self):
        self.decoded = [segment(confidence=0.2)]
        result = self.engine.transcribe(self.audio)
        self.assertEqual(result["status"], "uncertain")
        self.assertNotIn("score", result)

    def test_no_speech_and_repetitive_hallucinations_are_uncertain(self):
        for changes in [{"no_speech_prob": 0.8}, {"avg_logprob": -1.5}, {"compression_ratio": 3.5}]:
            with self.subTest(changes=changes):
                self.decoded = [segment(**changes)]
                self.assertEqual(self.engine.transcribe(self.audio)["status"], "uncertain")

    def test_missing_or_invalid_word_evidence_is_uncertain(self):
        for words in [[], [SimpleNamespace(word="hello", start=0, end=0.5, probability=float("nan"))]]:
            self.decoded = [segment(words=words)]
            self.assertEqual(self.engine.transcribe(self.audio)["status"], "uncertain")

    def test_empty_decode_abstains(self):
        self.decoded = []
        self.assertEqual(self.engine.transcribe(self.audio)["status"], "uncertain")

    def test_partially_missing_evidence_and_decode_limit_abstain(self):
        for changed in [segment(text=""), segment(words=[]), segment(tokens=list(range(180)))]:
            with self.subTest(segment=changed):
                self.decoded = [segment(), changed]
                self.assertEqual(self.engine.transcribe(self.audio)["status"], "uncertain")

    def test_split_segments_cannot_hide_reached_decode_limit(self):
        self.decoded = [segment(tokens=list(range(90))), segment(tokens=list(range(90)))]
        self.assertEqual(self.engine.transcribe(self.audio)["status"], "uncertain")

    def test_word_window_must_overlap_audio_with_positive_duration(self):
        for start, end in [(1.05, 1.08), (0.4, 0.4), (1.0, 1.05)]:
            self.decoded = [segment(words=[SimpleNamespace(
                word="hello", start=start, end=end, probability=0.9)])]
            result = self.engine.transcribe(self.audio)
            self.assertEqual(result["status"], "uncertain")
            self.assertEqual(result["words"], [])

    def test_rejects_invalid_audio_and_duration_before_decoding(self):
        invalid = [np.zeros((10, 2)), np.zeros(20), np.zeros(16000 * 31),
                   np.array([float("nan")] * 16000), np.full(16000, 2.0), [0.0] * 16000]
        for audio in invalid:
            with self.subTest(shape=getattr(audio, "shape", None)):
                with self.assertRaises(ValueError):
                    self.engine.transcribe(audio)
        self.assertEqual(self.calls, [])


class ModelArtifactTests(unittest.TestCase):
    def test_all_pinned_artifacts_are_verified_before_real_factory(self):
        contents = {name: name.encode() for name, _ in asr.MODEL_ARTIFACTS}
        contents["model.bin"] = b"model" * 250000  # Exercise streaming across blocks.
        expected = tuple((name, hashlib.sha256(data).hexdigest()) for name, data in contents.items())
        decoder = Mock()
        with tempfile.TemporaryDirectory() as directory:
            for name, data in contents.items():
                Path(directory, name).write_bytes(data)
            with patch.object(asr, "MODEL_ARTIFACTS", expected):
                with patch.dict("sys.modules", {"faster_whisper": SimpleNamespace(WhisperModel=decoder)}):
                    asr.EnglishAsr(directory)
                    decoder.assert_called_once()
                    self.assertTrue(decoder.call_args.kwargs["local_files_only"])
                    decoder.reset_mock()
                    for name, data in contents.items():
                        with self.subTest(artifact=name):
                            Path(directory, name).write_bytes(b"changed")
                            with self.assertRaisesRegex(ValueError, "checksum mismatch: " + name):
                                asr.EnglishAsr(directory)
                            decoder.assert_not_called()
                            Path(directory, name).write_bytes(data)

    def test_pinned_model_drift_is_rejected_before_decoder_construction(self):
        decoder = Mock()
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "model.bin").write_bytes(b"unexpected-model")
            with patch.dict("sys.modules", {"faster_whisper": SimpleNamespace(WhisperModel=decoder)}):
                with self.assertRaisesRegex(ValueError, "checksum mismatch: model.bin"):
                    asr.EnglishAsr(directory)
            decoder.assert_not_called()

    def test_missing_artifact_is_rejected_before_decoder_construction(self):
        decoder = Mock()
        with tempfile.TemporaryDirectory() as directory:
            with patch.dict("sys.modules", {"faster_whisper": SimpleNamespace(WhisperModel=decoder)}):
                with self.assertRaisesRegex(ValueError, "missing or unreadable: model.bin"):
                    asr.EnglishAsr(directory)
            decoder.assert_not_called()


if __name__ == "__main__":
    unittest.main()
