import unittest
from unittest.mock import Mock

import numpy as np

from assessment import Assessor, audio_chunks
from test_validation import request
from validation import parse_request


def aligned(text="Hello", status="matched", expected=None, heard=None):
    return {"text": text, "status": status, "expectedPhones": expected or ["h", "ə", "l", "oʊ"],
            "heardPhones": heard if heard is not None else ["h", "ə", "l", "oʊ"]}


class AssessmentTest(unittest.TestCase):
    def setUp(self):
        self.asr = Mock()
        self.asr.transcribe.return_value = {"status": "recognized", "text": "Hello.",
                                           "words": [{"text": "Hello.", "confidence": 0.9}]}
        self.phone = Mock()
        self.phone.recognize.return_value = [{"token": "h", "start": 0, "end": .1, "confidence": .9}]
        self.align = Mock(return_value=[aligned()])
        self.expected = Mock(return_value=[{"text": "Hello", "phones": ["h"]}])
        self.engine = Assessor(self.asr, self.phone, self.expected, self.align)

    def test_real_evidence_shape_never_numeric_grade(self):
        result = self.engine.assess(parse_request(request()))
        self.assertEqual(result["comparison"]["status"], "matched")
        self.assertTrue(all(score is None for score in result["scores"].values()))
        self.assertIsNone(result["words"][0]["accuracy"])
        self.assertEqual(result["words"][0]["comparison"]["heard"], ["h", "ə", "l", "oʊ"])

    def test_single_word_low_asr_confidence_does_not_override_acoustic_match(self):
        self.asr.transcribe.return_value = {"status": "uncertain", "text": "Halo", "words": []}
        self.assertEqual(self.engine.assess(parse_request(request()))["comparison"]["status"], "matched")

    def test_silence_never_calls_phone_recognizer(self):
        self.asr.transcribe.return_value = {"status": "no_speech", "text": "", "words": []}
        result = self.engine.assess(parse_request(request()))
        self.phone.recognize.assert_not_called()
        self.assertEqual(result["status"], "unrecognized")
        self.assertEqual(result["words"], [])

    def test_wrong_sound_gets_review(self):
        self.align.return_value = [aligned(status="review", heard=["s", "ɪ", "ŋ", "k"])]
        result = self.engine.assess(parse_request(request()))
        self.assertEqual(result["comparison"]["status"], "review")
        self.assertEqual(result["words"][0]["errorType"], "Mispronunciation")

    def test_unclear_is_not_correct(self):
        self.align.return_value = [aligned(status="uncertain", heard=[])]
        result = self.engine.assess(parse_request(request()))
        self.assertEqual(result["comparison"]["status"], "uncertain")
        self.assertEqual(result["words"][0]["errorType"], "Unknown")

    def test_unrecognized_and_too_short_audio_abstain(self):
        self.phone.recognize.return_value = []
        self.asr.transcribe.return_value = {"status": "uncertain", "text": "Hello\nthere", "words": []}
        result = self.engine.assess(parse_request(request()))
        self.assertEqual(result["recognizedText"], "Hello there")
        self.assertEqual(result["status"], "unrecognized")
        result = self.engine.assess(parse_request(request(seconds=.1)))
        self.assertEqual(result["status"], "unrecognized")

    def test_sentence_replacement_cannot_promote_uncertain_acoustic_evidence(self):
        self.asr.transcribe.return_value = {"status": "recognized", "text": "Goodbye", "words": []}
        self.align.return_value = [aligned("Hello", "uncertain")]
        result = self.engine.assess(parse_request(request("Hello", "sentence")))
        self.assertEqual(result["words"][0]["errorType"], "Unknown")
        self.assertEqual(result["words"][0]["comparison"]["status"], "uncertain")
        self.assertEqual(result["comparison"]["status"], "uncertain")

    def test_sentence_replacement_preserves_acoustic_review_and_match(self):
        self.asr.transcribe.return_value = {"status": "recognized", "text": "Goodbye", "words": []}
        self.align.return_value = [aligned("Hello", "review")]
        result = self.engine.assess(parse_request(request("Hello", "sentence")))
        self.assertEqual(result["words"][0]["errorType"], "Mispronunciation")
        self.assertEqual(result["comparison"]["status"], "review")
        self.align.return_value = [aligned("Hello", "matched")]
        result = self.engine.assess(parse_request(request("Hello", "sentence")))
        self.assertEqual(result["words"][0]["errorType"], "None")
        self.assertEqual(result["comparison"]["status"], "matched")

    def test_sentence_omission_and_insertion(self):
        self.align.return_value = [aligned("Hello"), aligned("team", "uncertain", ["t", "iː", "m"], [])]
        result = self.engine.assess(parse_request(request("Hello team", "sentence")))
        self.assertEqual(result["words"][1]["errorType"], "Omission")
        self.assertEqual(result["comparison"]["status"], "review")
        self.align.return_value = [aligned("Hello")]
        self.asr.transcribe.return_value = {"status": "recognized", "text": "Hello team", "words": []}
        result = self.engine.assess(parse_request(request("Hello", "sentence")))
        self.assertEqual(result["words"][-1]["errorType"], "Insertion")

    def test_uncertain_sentence_asr_does_not_create_omissions(self):
        self.align.return_value = [aligned("Hello"), aligned("team", "uncertain", ["t"], [])]
        self.asr.transcribe.return_value = {"status": "uncertain", "text": "Hello", "words": []}
        result = self.engine.assess(parse_request(request("Hello team", "sentence")))
        self.assertEqual(result["words"][1]["errorType"], "Unknown")

    def test_chunks_cover_30s_without_exceeding_model_limit(self):
        audio = np.zeros(30 * 16000, np.float32)
        chunks = audio_chunks(audio)
        self.assertTrue(all(len(chunk) <= 10 * 16000 for _, chunk in chunks))
        self.assertEqual(sum(len(chunk) for _, chunk in chunks), len(audio))
        self.assertEqual(chunks[0][0], 0)


if __name__ == "__main__":
    unittest.main()
