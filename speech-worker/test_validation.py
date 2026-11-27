import base64
import io
import unittest
import wave

import numpy as np

from validation import InvalidRequest, parse_request


def request(text="Hello", kind="word", seconds=0.5):
    stream = io.BytesIO()
    with wave.open(stream, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "NONE"))
        wav.writeframes((np.sin(np.arange(int(seconds * 16000))) * 2000).astype("<i2").tobytes())
    return {"requestId": "c26e6bee-c409-45b2-a132-b6010c46ffe3", "referenceText": text,
            "kind": kind, "consentVersion": "local-pronunciation-v1",
            "audioBase64": base64.b64encode(stream.getvalue()).decode()}


class ValidationTest(unittest.TestCase):
    def test_valid_audio_has_immutable_metadata(self):
        body = request("I'm happy.", "sentence")
        parsed = parse_request(body)
        self.assertEqual(parsed.reference_text, "I'm happy.")
        self.assertEqual(parsed.audio.dtype, np.float32)
        self.assertFalse(parsed.audio.flags.writeable)
        self.assertEqual(body["kind"], "sentence")

    def test_bad_envelope_and_consent(self):
        for bad in [None, [], {}, {**request(), "extra": 1}, {**request(), "requestId": "bad"},
                    {**request(), "consentVersion": "azure-pronunciation-v1"},
                    {**request(), "kind": "paragraph"}]:
            with self.subTest(bad=type(bad)):
                with self.assertRaises(InvalidRequest):
                    parse_request(bad)

    def test_text_bounds_and_word_kind(self):
        for text, kind in [("", "word"), ("a\nword", "sentence"), ("a" * 501, "word"),
                           ("a " * 61, "sentence"), ("a" * 101, "word"),
                           ("123", "word"), ("two words", "word")]:
            with self.subTest(text=text[:10]):
                with self.assertRaises(InvalidRequest):
                    parse_request(request(text, kind))

    def test_audio_canonical_and_bounded(self):
        good = request()
        for value in [None, "", "%%%%", good["audioBase64"] + "\n", "A" * 1400000,
                      request(seconds=0.05)["audioBase64"], request(seconds=30.01)["audioBase64"]]:
            with self.subTest(value_type=type(value)):
                with self.assertRaises(InvalidRequest):
                    parse_request({**good, "audioBase64": value})
        raw = bytearray(base64.b64decode(good["audioBase64"]))
        for offset in [0, 4, 8, 16, 20, 22, 24, 28, 32, 34, 36, 40]:
            broken = bytearray(raw)
            broken[offset] ^= 1
            with self.assertRaises(InvalidRequest):
                parse_request({**good, "audioBase64": base64.b64encode(broken).decode()})


if __name__ == "__main__":
    unittest.main()
