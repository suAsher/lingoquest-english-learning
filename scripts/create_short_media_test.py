"""Contract tests for reproducible, safe local media generation."""
import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location('short_media', Path(__file__).with_name('create-short-media.py'))
media = importlib.util.module_from_spec(spec)
spec.loader.exec_module(media)

class MediaTests(unittest.TestCase):
    def clip(self, **changes):
        return {'id':'daily-study-1','palette':'pine','art':'study','title':'STUDY TOGETHER',
                'lines':['Can you help me?','Please explain this word.','Of course.'],**changes}
    def test_manifest_rejects_unsafe_ids_duplicate_ids_and_wrong_turn_counts(self):
        for clips in [[self.clip(id='../escape')],[self.clip(),self.clip()],
                      [self.clip(lines=['One.'])],[self.clip(palette='missing')],
                      [self.clip(lines=['A.','B.',''])]]:
            with self.assertRaises(ValueError): media.validate_manifest(clips)
        self.assertEqual(media.validate_manifest([self.clip()])[0]['id'],'daily-study-1')
    def test_audio_fit_preserves_short_voices_and_speeds_long_voices_without_cutting(self):
        self.assertEqual(media.audio_speed(4.9),1)
        self.assertAlmostEqual(media.audio_speed(6.0),6.0/5.4)
        with self.assertRaises(ValueError): media.audio_speed(12)
    def test_incremental_render_requires_media_and_manifest_match(self):
        with tempfile.TemporaryDirectory() as folder:
            output=Path(folder); clip=self.clip()
            self.assertFalse(media.is_current(clip,output))
            (output/'daily-study-1.mp4').write_bytes(b'video')
            (output/'daily-study-1.jpg').write_bytes(b'poster')
            media.write_receipt(clip,output)
            self.assertTrue(media.is_current(clip,output))
            self.assertFalse(media.is_current(self.clip(lines=['Changed.','B.','C.']),output))

if __name__=='__main__': unittest.main()
