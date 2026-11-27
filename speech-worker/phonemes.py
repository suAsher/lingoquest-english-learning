"""Independent acoustic phone recognition and conservative reference comparison.

The model recognizes sounds; it is not a calibrated pronunciation grader.
Expected text is only used after free CTC decoding and never enters the model.
eSpeak references are dictionary estimates, especially for names and acronyms;
callers must not present a match or difference as proof of a person's name.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess

import numpy as np

from validation import word_tokens

SAMPLE_RATE = 16000
MAX_SECONDS = 10
MODEL_SHA256 = "cd51f95340d31f72ffefc1b734bb6fae91f2f8b0964eb450a838ef7344a72876"
VOCAB_SHA256 = "d732ab2456c0c017930001dc9af0b41b3b93d25b2eb9740bf9d925508d7d87d0"
MIN_PHONE_EVIDENCE = 0.5  # Abstention heuristic, never a pronunciation grade.
FUNCTION_WORDS = frozenset("a an the to into of and for from at can could would should are am was were be been he his him her you us them have has had do does".split())
VOWELS = frozenset("i iː ɪ ɛ æ ɑ ɑː ɒ ɔ ɔː ʊ u uː ʌ ə ɐ ɜ ɜː ɚ ᵻ eɪ aɪ ɔɪ oʊ aʊ ɛɹ ɪɹ ʊɹ ɑːɹ ɔːɹ".split())


def _verify_digest(path, expected):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    if digest.hexdigest() != expected:
        raise ValueError("Local phoneme model artifact digest does not match")


def _audio_input(audio):
    if not isinstance(audio, np.ndarray) or audio.ndim != 1:
        raise ValueError("Expected mono audio at 16000 Hz")
    if not 3200 <= audio.size <= MAX_SECONDS * SAMPLE_RATE:
        raise ValueError("Phone recognition requires 0.2 to 10 seconds of audio")
    if not np.issubdtype(audio.dtype, np.floating):
        raise ValueError("Expected normalized floating point audio")
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) > 1:
        raise ValueError("Audio contains invalid samples")
    return np.ascontiguousarray(audio, dtype=np.float32)


def pad_edges(audio):
    """Supply a short acoustic boundary only when the recording lacks silence."""
    edge = int(0.12 * SAMPLE_RATE)
    budget = MAX_SECONDS * SAMPLE_RATE - len(audio)
    start_active = float(np.sqrt(np.mean(audio[:edge] ** 2))) >= 0.001
    end_active = float(np.sqrt(np.mean(audio[-edge:] ** 2))) >= 0.001
    before = min(int(0.15 * SAMPLE_RATE), budget // 2) if start_active else 0
    after = min(int(0.15 * SAMPLE_RATE), budget - before) if end_active else 0
    return np.pad(audio, (before, after)), before / SAMPLE_RATE


def decode_ctc(logits, vocab, duration):
    """Greedy CTC: collapse adjacent ids first, then remove blank id zero."""
    if logits.ndim != 2 or not logits.size or not np.isfinite(logits).all():
        raise ValueError("Invalid acoustic model output")
    if logits.shape[1] != len(vocab) or not 0 < duration <= MAX_SECONDS:
        raise ValueError("Unexpected acoustic model vocabulary or duration")
    ids = np.argmax(logits, axis=-1)
    shifted = logits.astype(np.float64) - logits.max(axis=1, keepdims=True)
    probabilities = np.exp(shifted)
    probabilities = probabilities / probabilities.sum(axis=1, keepdims=True)
    boundaries = [0, *list(np.flatnonzero(ids[1:] != ids[:-1]) + 1), len(ids)]
    result = []
    for start, end in zip(boundaries[:-1], boundaries[1:]):
        token_id = int(ids[start])
        if token_id == 0:
            continue
        token = vocab.get(token_id, "<unk>")
        if token in ("<s>", "</s>"):
            token = "<unk>"
        result.append({"token": token, "start": round(min(start * 0.02, duration), 3),
                       "end": round(min(end * 0.02 + 0.005, duration), 3),
                       "confidence": round(float(probabilities[start:end, token_id].max()), 5)})
    return result


class PhonemeRecognizer:
    def __init__(self, model_dir):
        folder = Path(model_dir)
        model = folder / "wav2vec2_int8.onnx"
        vocabulary = folder / "vocab.json"
        _verify_digest(model, MODEL_SHA256)
        _verify_digest(vocabulary, VOCAB_SHA256)
        self.vocab = {int(value): key for key, value in json.loads(vocabulary.read_text()).items()}
        import onnxruntime as ort

        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        self.session = ort.InferenceSession(str(model), sess_options=options,
                                           providers=["CPUExecutionProvider"])
        inputs, outputs = self.session.get_inputs(), self.session.get_outputs()
        if len(inputs) != 1 or inputs[0].name != "input_values" or inputs[0].type != "tensor(float)":
            raise ValueError("Unexpected phoneme model input")
        if len(outputs) != 1 or outputs[0].name != "logits" or outputs[0].shape[-1] != 392:
            raise ValueError("Unexpected phoneme model output")

    def recognize(self, audio):
        audio = _audio_input(audio)
        if float(np.sqrt(np.mean(audio * audio))) < 0.001:
            return []
        duration = audio.size / SAMPLE_RATE
        audio, offset = pad_edges(audio)
        normalized = (audio - audio.mean()) / np.sqrt(audio.var() + 1e-7)
        logits = self.session.run(["logits"], {"input_values": normalized[None, :]})[0]
        if logits.ndim != 3 or logits.shape[0] != 1:
            raise ValueError("Unexpected acoustic model batch")
        phones = decode_ctc(logits[0], self.vocab, audio.size / SAMPLE_RATE)
        return [{**phone, "start": round(max(0.0, phone["start"] - offset), 3),
                 "end": round(min(duration, phone["end"] - offset), 3)}
                for phone in phones if phone["end"] > offset and phone["start"] < duration + offset]


def expected_words(text, runner=None):
    """Return spelling and indivisible eSpeak phones for every reference word."""
    if not isinstance(text, str) or len(text) > 2000 or any(ord(char) < 32 for char in text):
        raise ValueError("Invalid reference text")
    words = word_tokens(text)
    if not words or len(words) > 120:
        raise ValueError("Reference must contain between 1 and 120 English words")
    execute = runner or subprocess.run
    result = []
    for word in words:
        response = execute(["espeak-ng", "-q", "-v", "en-us", "--ipa", "--sep=_", "--stdin"],
                           input=word.replace("’", "'") + "\n", text=True, capture_output=True,
                           timeout=3, check=False)
        if response.returncode != 0 or not response.stdout.strip():
            raise RuntimeError("English phonemizer could not produce a reference")
        raw = re.sub(r"\([a-z-]+\)", "", response.stdout)
        raw = raw.translate(str.maketrans("", "", "ˈˌ'-"))
        tokens = [token for token in re.split(r"[_\s]+", raw.strip()) if token]
        if not tokens:
            raise RuntimeError("English phonemizer returned an empty reference")
        supported = len(tokens) <= 100 and all(len(token) <= 30 for token in tokens)
        result.append({"text": word, "phones": tokens if supported else []})
    return result


def _edit_operations(expected, heard):
    rows = len(expected) + 1
    cols = len(heard) + 1
    costs = [[0] * cols for _ in range(rows)]
    for row in range(rows):
        costs[row][0] = row
    for col in range(cols):
        costs[0][col] = col
    for row in range(1, rows):
        for col in range(1, cols):
            costs[row][col] = min(costs[row - 1][col] + 1, costs[row][col - 1] + 1,
                                  costs[row - 1][col - 1] + (expected[row - 1] != heard[col - 1]))
    row, col = len(expected), len(heard)
    operations = []
    while row or col:
        mismatch = row and col and expected[row - 1] != heard[col - 1]
        if row and col and costs[row][col] == costs[row - 1][col - 1] + mismatch:
            operations.append(("replace" if mismatch else "match", row - 1, col - 1))
            row, col = row - 1, col - 1
        elif row and costs[row][col] == costs[row - 1][col] + 1:
            operations.append(("delete", row - 1, None))
            row -= 1
        else:
            operations.append(("insert", min(row, len(expected) - 1), col - 1))
            col -= 1
    return list(reversed(operations))


def _variant_sequence(tokens, function_word=False):
    """Only used to abstain: never turns a dictionary variant into a pass.

    eSpeak's isolated words differ from connected speech: vowel length labels,
    weak function-word vowels, and glottal /t/ before a syllabic nasal. These
    observed limitations are documented by the real LibriSpeech smoke probes.
    /ɪ/ and /iː/ remain distinct outside function words (ship versus sheep).
    """
    expansions = {"n̩": ("ə", "n"), "l̩": ("ə", "l"), "əl": ("ə", "l")}
    expanded = [part for token in tokens for part in expansions.get(token, (token,))]
    duration = {"iː": "i", "uː": "u", "ɑː": "ɑ", "ɔː": "ɔ"}
    return tuple(
        "vowel" if function_word and token in VOWELS else
        "t" if token == "ʔ" and expanded[index + 1:index + 3] == ["ə", "n"] else
        duration.get(token, token)
        for index, token in enumerate(expanded)
    )


def _variant_only(word, target, observed):
    if _variant_sequence(target) == _variant_sequence(observed):
        return True
    return (word.lower() in FUNCTION_WORDS and
            _variant_sequence(target, True) == _variant_sequence(observed, True))


def align_words(expected, heard):
    """Report acoustic agreement, suspected difference, or insufficient evidence."""
    targets = [(index, token) for index, word in enumerate(expected) for token in word["phones"]]
    if len(targets) > 500 or len(heard) > 500:
        raise ValueError("Expected at most 500 reference and recognized phones")
    if not targets:
        return [{"text": word["text"], "expectedPhones": [], "heardPhones": [],
                 "status": "uncertain"} for word in expected]
    operations = _edit_operations([item[1] for item in targets], [item["token"] for item in heard])
    agreement = sum(op == "match" for op, _, _ in operations) / max(len(targets), len(heard), 1)
    result = []
    for index, word in enumerate(expected):
        assigned = [(op, observed) for op, target, observed in operations if targets[target][0] == index]
        evidence = [heard[observed] for _, observed in assigned if observed is not None]
        stable = evidence and all(item["confidence"] >= MIN_PHONE_EVIDENCE and
                                  not item["token"].startswith("<") for item in evidence)
        status = "uncertain"
        # A single prompted word needs no uncertain cross-word allocation.
        # Stable, different sounds support a possible difference, never a grade.
        single_word_evidence = len(expected) == 1 and len(word["phones"]) >= 2 and len(evidence) >= 2
        if stable and (agreement >= 0.4 or single_word_evidence):
            status = "matched" if all(op == "match" for op, _ in assigned) else "review"
        observed = [item["token"] for item in evidence]
        if status == "review" and _variant_only(word["text"], word["phones"], observed):
            status = "uncertain"
        if len(observed) > 100 or any(len(token) > 30 for token in observed):
            observed, status = [], "uncertain"
        result.append({"text": word["text"], "expectedPhones": list(word["phones"]),
                       "heardPhones": observed, "status": status})
    return result
