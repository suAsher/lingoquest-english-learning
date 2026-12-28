"""Speak a line with the open Kokoro-82M voices (Apache 2.0), offline.

The model is not in the repository. Get kokoro-v1.0.onnx and voices-v1.0.bin from the
thewh1teagle/kokoro-onnx release page, install `kokoro-onnx soundfile` in a Python 3.10+
environment, and run the three create-*-audio.py scripts with that Python and
LINGOQUEST_KOKORO pointing at the folder with both files. `--check` needs none of this.

Story files and manifests keep their old cast names, because file addresses that published
apps already use are derived from them. CAST says which voice speaks for each name now.
"""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
# Part of every receipt, so changing how lines are spoken makes the old files stale.
ENGINE = "kokoro-v1.0-a"
# American speech, except one supporting voice with a British accent.
CAST = {
    "Samantha": "af_heart",
    "Karen": "af_bella",
    "Tessa": "af_kore",
    "Moira": "bf_emma",
    "Daniel": "am_michael",
    "Rishi": "am_fenrir",
}
# The scripts give words per minute. Kokoro takes a factor on its own, brisk pace.
SPEED = {140: 0.85, 145: 0.73, 150: 0.84, 170: 0.84, 185: 0.93}
LOUDNESS = 10 ** (-17 / 20)
# Alone, a word or a short line can start with a stray "uh". Spoken after a lead-in it does
# not, and the lead-in is cut off again at the pause that follows it.
LEADS = ("ðə nˈɛkst wˈʌn ɪz ðˈɪs. … ", "ðə nˈɛkst wˈʌn ɪz. ", "lˈɪsᵊn tə ðˈɪs wˈʌn. … ",
         "ðə nˈɛkst wˈʌn ɪz ðˈɪs. … … ", "hˈɪɹ ɪt ˈɪz. … ")
WORD_LEAD = "ðə wˈɜɹd ɪz: "
SHORT_WORDS = 8

# espeak symbols to the ones Kokoro was trained on (misaki's table).
COMMON = [
    ("ʔˌn̩", "tᵊn"), ("ʔn̩", "tᵊn"), ("ʔn", "tᵊn"), ("ʔ", "t"),
    ("aɪ", "I"), ("aʊ", "W"), ("dʒ", "ʤ"), ("eɪ", "A"), ("tʃ", "ʧ"), ("ɔɪ", "Y"),
    ("ɚ", "əɹ"), ("r", "ɹ"), ("ɐ", "ə"), ("ɬ", "l"), ("ʲ", ""), ("̃", ""),
]
AMERICAN = [("oʊ", "O"), ("ɜːɹ", "ɜɹ"), ("ɜː", "ɜɹ"), ("ɪə", "iə"), ("ː", ""), ("ɾ", "T"), ("e", "A"), ("o", "ɔ")]
BRITISH = [("eə", "ɛː"), ("iə", "ɪə"), ("əʊ", "Q"), ("oʊ", "Q"), ("ɾ", "t"), ("e", "ɛ")]


def convert(espeak, british=False):
    for old, new in COMMON + (BRITISH if british else AMERICAN):
        espeak = espeak.replace(old, new)
    # "around" would get two r sounds, and "explain" a full first vowel.
    return re.sub(r"(?<![\wˈˌ])ɛ(?=ks|ɡz)", "ɪ", espeak.replace("ɹɹ", "ɹ"))


def from_ipa(ipa):
    """The word list's own transcription, which knows "record" the verb from the noun."""
    text = re.sub(r"[()]|̬", "", ipa)
    for old, new in [("l̩", "ᵊl"), ("n̩", "ᵊn"), ("ɝ", "ɜɹ"), ("ɜr", "ɜɹ"), ("ɚ", "əɹ"), ("dʒ", "ʤ"), ("tʃ", "ʧ"),
                     ("aɪ", "I"), ("aʊ", "W"), ("eɪ", "A"), ("ɔɪ", "Y"), ("oʊ", "O"), ("r", "ɹ"), ("ɡ", "ɡ")]:
        text = text.replace(old, new)
    text = re.sub(r"([IW])ɹ", r"\1əɹ", text)
    vowels = "AIOWYaeiouæɑɔəɛɜɪʊʌᵊ"
    if "ˈ" not in text and text not in ("ə", "ðə"):
        first = next((i for i, c in enumerate(text) if c in vowels), 0)
        return text[:first] + "ˈ" + text[first:]
    # Kokoro marks the stressed vowel, not the start of the syllable.
    out, mark = "", ""
    for char in text:
        if char in "ˈˌ":
            mark = char
        elif mark and char in vowels:
            out, mark = out + mark + char, ""
        else:
            out += char
    return out


_state = {}


def _engine():
    if not _state:
        folder = os.environ.get("LINGOQUEST_KOKORO")
        if not folder:
            raise SystemExit("Set LINGOQUEST_KOKORO to the folder with kokoro-v1.0.onnx and voices-v1.0.bin.")
        import onnxruntime
        from kokoro_onnx import Kokoro
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = 2
        session = onnxruntime.InferenceSession(str(Path(folder) / "kokoro-v1.0.onnx"), options,
                                               providers=["CPUExecutionProvider"])
        _state["kokoro"] = Kokoro.from_session(session, str(Path(folder) / "voices-v1.0.bin"))
        _state["fixes"] = json.loads((ROOT / "scripts/voice-fixes.json").read_text())
    return _state["kokoro"], _state["fixes"]


def phonemes(text, voice, ipa=None):
    if ipa:
        return from_ipa(ipa) + "."
    kokoro, fixes = _engine()
    spoken = text
    if text in fixes["past_read"]:
        spoken = re.sub(r"\bread\b", "red", spoken)
    for pattern, sound in fixes["rules"]:
        spoken = re.sub(pattern, sound, spoken)
    if not re.search(r"[.!?]$", spoken):
        spoken += "."
    british = CAST[voice].startswith("b")
    names = fixes["names"]
    # Chinese names are written in Kokoro's own symbols, because no English spelling gets them right.
    # A stand-in word holds the place, so the rest of the sentence keeps its rhythm.
    order = []

    def hold(match):
        order.append(names[match.group(0)])
        return "Zorp"
    spoken = re.sub("|".join(rf"(?<!\w){re.escape(name)}(?!\w)" for name in names), hold, spoken)
    sound = convert(kokoro.tokenizer.phonemize(spoken, "en-gb" if british else "en-us"), british)
    for name in order:
        sound, found = re.subn(r"z[ˈˌ]?[ɔɑɒ]ː?ɹ?p(s?)", lambda m: name + ("z" if m.group(1) else ""), sound, count=1)
        if not found:
            raise ValueError("Lost a name in: " + text)
    return sound


def is_short(text):
    return len(text.split()) <= SHORT_WORDS or len(re.split(r"[.!?]", text)[0].split()) <= 2


def engine_for(text):
    """What goes into a file's receipt: how this line is spoken."""
    return ENGINE + ("+lead" if is_short(text) else "")


def _level(sound, hz):
    import numpy as np
    frame = hz // 100
    return 10 * np.log10((sound[:len(sound) // frame * frame].reshape(-1, frame) ** 2).mean(1) + 1e-9)


def _after_lead(kokoro, sounds, voice, speed, word):
    """Says the line after a lead-in and returns only the line."""
    import numpy as np
    for lead in ((WORD_LEAD,) if word else ()) + LEADS:
        key = (lead, voice, speed)
        if key not in _state:
            alone, hz = kokoro.create(lead.strip(), voice=voice, speed=speed, is_phonemes=True)
            _state[key] = int(np.flatnonzero(_level(alone, hz) > -40)[-1])
        end = _state[key]
        sound, hz = kokoro.create(lead + sounds, voice=voice, speed=speed, is_phonemes=True)
        level = _level(sound, hz)
        best, quiet = (0, 0), 0
        for index, value in enumerate(level[:int(end * 1.45) + 40]):
            if value < -40:
                quiet += 1
                continue
            # Only the pause where the lead-in ends, not one inside the line.
            if quiet > best[0] and index > end * 0.85 and index - quiet < end * 1.25:
                best = (quiet, index)
            quiet = 0
        if best[0] >= 6:
            # Soft first sounds (f, th, h) begin below the threshold.
            return sound[(best[1] - min(6, best[0] // 2)) * (hz // 100):], hz
    # A few lines run straight on from every lead-in. They are said without one.
    return None


def speak(text, voice, rate, target, ipa=None, bitrate=64000):
    """Writes one AAC file with a short silence first, so players do not clip the first sound."""
    import numpy as np
    import soundfile as sf
    kokoro, _ = _engine()
    sounds = phonemes(text, voice, ipa)
    led = _after_lead(kokoro, sounds, CAST[voice], SPEED[rate], len(text.split()) == 1) if is_short(text) else None
    if led:
        sound, hz = led
    else:
        if is_short(text):
            print("Said without a lead-in: " + text, flush=True)
        sound, hz = kokoro.create(sounds, voice=CAST[voice], speed=SPEED[rate], is_phonemes=True)
    loud = np.flatnonzero(np.abs(sound) > 0.008)
    if not len(loud):
        raise ValueError("Silent narration: " + text)
    sound = sound[max(0, loud[0] - int(0.02 * hz)):loud[-1] + int(0.1 * hz)]
    frame = hz // 50
    energy = (sound[:len(sound) // frame * frame].reshape(-1, frame) ** 2).mean(1)
    sound = sound * (LOUDNESS / np.sqrt(energy[energy > energy.max() * 1e-3].mean()))
    # Round off the few highest peaks instead of making the whole line quieter.
    over = np.abs(sound) > 0.75
    sound[over] = np.sign(sound[over]) * (0.75 + 0.2 * np.tanh((np.abs(sound[over]) - 0.75) / 0.2))
    sound = np.concatenate([np.zeros(int(0.15 * hz)), sound, np.zeros(int(0.12 * hz))]).astype("float32")
    with tempfile.TemporaryDirectory(prefix="lingoquest-voice-") as folder:
        wav, encoded = Path(folder) / "v.wav", Path(folder) / "v.m4a"
        sf.write(wav, sound, hz)
        subprocess.run(["/usr/bin/afconvert", str(wav), str(encoded), "-f", "m4af", "-d", "aac",
                        "-b", str(bitrate), "-c", "1", "-q", "127"], capture_output=True, text=True, check=True)
        if encoded.stat().st_size < 1000:
            raise ValueError("Invalid narration: " + text)
        target.parent.mkdir(parents=True, exist_ok=True)
        staged = target.with_suffix(".tmp")
        staged.write_bytes(encoded.read_bytes())
        staged.replace(target)
    return len(sound) / hz
