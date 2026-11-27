"""Free acoustic decoding must never be steered by the reference text."""
import tempfile
import hashlib
import json
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np

import phonemes


def phone(token, confidence=0.95):
    return {"token": token, "start": 0.1, "end": 0.2, "confidence": confidence}


class PhonemeTests(unittest.TestCase):
    def test_ctc_blank_separates_repeated_phone_and_retains_diphthong(self):
        ids = [0, 1, 1, 0, 1, 2, 2, 0]
        logits = np.full((len(ids), 4), -8.0, dtype=np.float32)
        logits[np.arange(len(ids)), ids] = 8
        result = phonemes.decode_ctc(logits, {0: "<pad>", 1: "p", 2: "aɪ", 3: "<unk>"}, 1.0)
        self.assertEqual([item["token"] for item in result], ["p", "p", "aɪ"])
        self.assertGreater(result[1]["start"], result[0]["end"])
        self.assertTrue(all(0 <= item["confidence"] <= 1 for item in result))

    def test_unknown_is_preserved_as_uncertain_evidence(self):
        result = phonemes.decode_ctc(np.array([[0.0, 8.0]]), {0: "<pad>", 1: "<unk>"}, 1)
        self.assertEqual(result[0]["token"], "<unk>")

    def test_bad_logits_are_rejected(self):
        for logits in [np.zeros((2, 2, 2)), np.full((2, 2), np.nan), np.zeros((0, 2))]:
            with self.assertRaises(ValueError):
                phonemes.decode_ctc(logits, {0: "<pad>", 1: "p"}, 1)

    def test_safe_phonemizer_uses_stdin_newline_and_preserves_words(self):
        calls = []
        def runner(args, **options):
            calls.append((args, options))
            return SimpleNamespace(returncode=0, stdout="ʃ_ˈiː_p\n", stderr="")
        result = phonemes.expected_words("Sheep, sheep!", runner=runner)
        self.assertEqual([item["text"] for item in result], ["Sheep", "sheep"])
        self.assertEqual(result[0]["phones"], ["ʃ", "iː", "p"])
        self.assertEqual(calls[0][1]["input"], "Sheep\n")
        self.assertNotIn("shell", calls[0][1])
        self.assertEqual(calls[0][0][-1], "--stdin")

    def test_invalid_reference_and_phonemizer_failure_are_not_success(self):
        for text in ["", "!!!", "x" * 2001, "hi\x00there"]:
            with self.assertRaises(ValueError):
                phonemes.expected_words(text)
        failed = lambda *a, **kw: SimpleNamespace(returncode=1, stdout="", stderr="private detail")
        with self.assertRaisesRegex(RuntimeError, "phonemizer"):
            phonemes.expected_words("hello", runner=failed)

    def test_matching_word_has_no_invented_score(self):
        result = phonemes.align_words([{"text": "ship", "phones": ["ʃ", "ɪ", "p"]}],
                                      [phone("ʃ"), phone("ɪ"), phone("p")])
        self.assertEqual(result[0]["status"], "matched")
        self.assertNotIn("score", result[0])

    def test_minimal_pair_exposes_actual_heard_phone(self):
        result = phonemes.align_words([{"text": "sheep", "phones": ["ʃ", "iː", "p"]}],
                                      [phone("ʃ"), phone("ɪ"), phone("p")])
        self.assertEqual(result[0]["status"], "review")
        self.assertEqual(result[0]["heardPhones"], ["ʃ", "ɪ", "p"])

    def test_no_audio_and_weak_acoustics_abstain(self):
        expected = [{"text": "ship", "phones": ["ʃ", "ɪ", "p"]}]
        self.assertEqual(phonemes.align_words(expected, [])[0]["status"], "uncertain")
        weak = [phone("ʃ"), phone("ɪ", 0.1), phone("p")]
        self.assertEqual(phonemes.align_words(expected, weak)[0]["status"], "uncertain")

    def test_insertion_and_omission_are_attached_without_forcing_match(self):
        expected = [{"text": "hi", "phones": ["h", "aɪ"]}, {"text": "there", "phones": ["ð", "ɛ", "ɹ"]}]
        result = phonemes.align_words(expected, [phone("h"), phone("aɪ"), phone("p")])
        self.assertEqual(result[0]["status"], "matched")
        self.assertNotEqual(result[1]["status"], "matched")

    def test_clear_single_word_difference_is_flagged_without_a_grade(self):
        result = phonemes.align_words([{"text": "ship", "phones": ["ʃ", "ɪ", "p"]}],
                                      [phone("b"), phone("aʊ"), phone("n")])
        self.assertEqual(result[0]["status"], "review")
        self.assertNotIn("score", result[0])

    def test_low_agreement_sentence_and_weak_single_word_abstain(self):
        expected = [{"text": "ship", "phones": ["ʃ", "ɪ", "p"]}]
        weak = [phone("b"), phone("aʊ", 0.1), phone("n")]
        self.assertEqual(phonemes.align_words(expected, weak)[0]["status"], "uncertain")
        sentence = [*expected, {"text": "team", "phones": ["t", "iː", "m"]}]
        heard = [phone("b"), phone("aʊ"), phone("n")]
        self.assertTrue(all(word["status"] == "uncertain" for word in phonemes.align_words(sentence, heard)))
        self.assertEqual(phonemes.align_words(expected, [phone("b")])[0]["status"], "uncertain")
        unknown = [phone("<unk>"), phone("aʊ"), phone("n")]
        self.assertEqual(phonemes.align_words(expected, unknown)[0]["status"], "uncertain")

    def test_stable_cross_word_comparison_is_review_in_both_directions(self):
        references = {"account": ["ɐ", "k", "aʊ", "n", "t"],
                      "cloud": ["k", "l", "aʊ", "d"], "team": ["t", "iː", "m"]}
        for name, target in references.items():
            for spoken_name, observed in references.items():
                with self.subTest(reference=name, spoken=spoken_name):
                    result = phonemes.align_words([{"text": name, "phones": target}], [phone(p) for p in observed])
                    self.assertEqual(result[0]["status"], "matched" if name == spoken_name else "review")

    def test_dictionary_duration_and_connected_speech_variants_abstain(self):
        cases = [("be", ["b", "iː"], ["b", "i"]),
                 ("to", ["t", "uː"], ["t", "ə"]),
                 ("into", ["ɪ", "n", "t", "ʊ"], ["ɪ", "n", "t", "ə"]),
                 ("mutton", ["m", "ʌ", "ʔ", "n̩"], ["m", "ʌ", "t", "ə", "n"]),
                 ("fattened", ["f", "æ", "ʔ", "n̩", "d"], ["f", "æ", "t", "ə", "n", "d"])]
        for word, target, observed in cases:
            with self.subTest(word=word):
                result = phonemes.align_words([{"text": word, "phones": target}], [phone(p) for p in observed])
                self.assertEqual(result[0]["status"], "uncertain")
                self.assertEqual(result[0]["heardPhones"], observed)

    def test_different_word_never_passes_and_vowel_minimal_pair_is_not_collapsed(self):
        cases = [(["t", "iː", "m"], ["k", "l", "aʊ", "d"]),
                 (["ʃ", "iː", "p"], ["ʃ", "ɪ", "p"])]
        for target, observed in cases:
            result = phonemes.align_words([{"text": "sheep", "phones": target}], [phone(p) for p in observed])
            self.assertNotEqual(result[0]["status"], "matched")
        self.assertEqual(result[0]["status"], "review")

    def test_unsupported_reference_word_abstains_without_breaking_sentence(self):
        expected = [{"text": "hello", "phones": []}, {"text": "hi", "phones": ["h", "aɪ"]}]
        result = phonemes.align_words(expected, [phone("h"), phone("aɪ")])
        self.assertEqual([item["status"] for item in result], ["uncertain", "matched"])
        self.assertEqual(phonemes.align_words(expected[:1], [])[0]["status"], "uncertain")

    def test_padding_repairs_clipped_edges_without_exceeding_ten_seconds(self):
        audio = np.ones(8000, dtype=np.float32) * 0.05
        prepared, offset = phonemes.pad_edges(audio)
        self.assertEqual(offset, 0.15)
        self.assertEqual(len(prepared), 12800)
        padded = np.pad(audio, (3200, 3200))
        self.assertEqual(len(phonemes.pad_edges(padded)[0]), len(padded))
        self.assertEqual(len(phonemes.pad_edges(np.ones(160000, dtype=np.float32))[0]), 160000)

    def test_recognition_validates_audio_and_never_accepts_reference(self):
        engine = object.__new__(phonemes.PhonemeRecognizer)
        engine.vocab = {0: "<pad>", 1: "p"}
        calls = []
        def run(outputs, inputs):
            calls.append(inputs)
            return [np.array([[[0, 9], [0, 9]]], dtype=np.float32)]
        engine.session = SimpleNamespace(run=run)
        audio = np.sin(np.arange(16000) / 30).astype(np.float32) * 0.1
        with patch.object(phonemes, "pad_edges", side_effect=lambda value: (value, 0)):
            self.assertEqual(engine.recognize(audio)[0]["token"], "p")
        self.assertEqual(set(calls[0]), {"input_values"})
        self.assertAlmostEqual(float(calls[0]["input_values"].mean()), 0, places=5)
        self.assertEqual(engine.recognize(np.zeros(16000, dtype=np.float32)), [])
        for invalid in [audio.tolist(), np.zeros(10), np.zeros(160001), np.zeros((100, 2)),
                        np.ones(16000, dtype=np.int16), np.full(16000, np.nan), np.full(16000, 2.0)]:
            with self.assertRaises(ValueError):
                engine.recognize(invalid)

    def test_pinned_artifacts_must_match_before_any_session_load(self):
        with tempfile.TemporaryDirectory() as name:
            Path(name, "wav2vec2_int8.onnx").write_bytes(b"not a model")
            Path(name, "vocab.json").write_text("{}")
            with self.assertRaisesRegex(ValueError, "digest"):
                phonemes.PhonemeRecognizer(name)

    def test_cpu_session_threads_and_expected_model_interface(self):
        captures = []
        inputs = [SimpleNamespace(name="input_values", type="tensor(float)")]
        outputs = [SimpleNamespace(name="logits", shape=[1, "frames", 392])]
        session = SimpleNamespace(get_inputs=lambda: inputs, get_outputs=lambda: outputs)
        def factory(*args, **kwargs):
            captures.append(kwargs)
            return session
        runtime = SimpleNamespace(SessionOptions=SimpleNamespace,
                                  ExecutionMode=SimpleNamespace(ORT_SEQUENTIAL="sequential"),
                                  InferenceSession=factory)
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "vocab.json").write_text(json.dumps({"<pad>": 0, "p": 1}))
            with patch.object(phonemes, "_verify_digest"), patch.dict("sys.modules", {"onnxruntime": runtime}):
                engine = phonemes.PhonemeRecognizer(directory)
                self.assertIs(engine.session, session)
                self.assertEqual(captures[0]["providers"], ["CPUExecutionProvider"])
                self.assertEqual(captures[0]["sess_options"].intra_op_num_threads, 2)
                inputs[0] = SimpleNamespace(name="reference_text", type="tensor(string)")
                with self.assertRaisesRegex(ValueError, "input"):
                    phonemes.PhonemeRecognizer(directory)
                inputs[0] = SimpleNamespace(name="input_values", type="tensor(float)")
                outputs[0] = SimpleNamespace(name="logits", shape=[1, 20, 100])
                with self.assertRaisesRegex(ValueError, "output"):
                    phonemes.PhonemeRecognizer(directory)

    def test_digest_checks_entire_local_file(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory, "artifact")
            data = b"trusted weights" * 100000
            path.write_bytes(data)
            phonemes._verify_digest(path, hashlib.sha256(data).hexdigest())
            with self.assertRaises(ValueError):
                phonemes._verify_digest(path, "0" * 64)

    def test_reference_word_bounds_and_separator_edge_cases(self):
        def runner(*args, **kwargs):
            return SimpleNamespace(returncode=0, stdout="(en) dʒ_ˌiː__ˌɛ_m_ˈaɪ\n", stderr="")
        result = phonemes.expected_words("GMI-Team 2 café", runner=runner)
        self.assertEqual([item["text"] for item in result], ["GMI", "Team", "2", "café"])
        self.assertEqual(result[0]["phones"], ["dʒ", "iː", "ɛ", "m", "aɪ"])
        with self.assertRaises(ValueError):
            phonemes.expected_words("a " * 121, runner=runner)
        oversized = lambda *a, **kw: SimpleNamespace(returncode=0, stdout="p_" * 101, stderr="")
        self.assertEqual(phonemes.expected_words("hello", runner=oversized)[0]["phones"], [])


if __name__ == "__main__":
    unittest.main()
