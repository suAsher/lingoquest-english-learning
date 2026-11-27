import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("narration", Path(__file__).with_name("create-practice-audio.py"))
narration = importlib.util.module_from_spec(spec)
spec.loader.exec_module(narration)

class EntryValidation(unittest.TestCase):
    def entry(self, collection):
        ident = "a" * 24
        return {"id": ident, "voice": "Samantha", "rate": 150, "text": "Hello.", "url": f"/media/{collection}/{ident}.m4a"}

    def test_original_and_conversation_entries(self):
        for collection in ["practice", "conversation"]:
            narration.validate_entry(self.entry(collection), collection)

    def test_cross_collection_and_traversal_are_rejected(self):
        with self.assertRaises(ValueError):
            narration.validate_entry(self.entry("conversation"), "practice")
        with self.assertRaises(ValueError):
            narration.validate_entry(self.entry("../outside"), "../outside")

    def test_untrusted_voice_or_rate_are_rejected(self):
        for updates in [{"voice": "Other"}, {"rate": 200}, {"text": ""}, {"id": "../unsafe"}]:
            with self.assertRaises(ValueError):
                narration.validate_entry({**self.entry("practice"), **updates}, "practice")

if __name__ == "__main__":
    unittest.main()
