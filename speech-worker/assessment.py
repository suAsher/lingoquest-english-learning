"""Combine independent word and sound evidence without inventing grades."""
from difflib import SequenceMatcher

import numpy as np

from validation import word_tokens

SAMPLE_RATE = 16000


def display_text(text):
    return "".join(" " if ord(char) < 32 or ord(char) == 127 else char for char in text)[:2000].strip()


def audio_chunks(audio):
    """Bound acoustic memory; choose the quietest 20ms point between 8 and 9s."""
    chunks, offset = [], 0
    while len(audio) - offset > 10 * SAMPLE_RATE:
        candidates = range(offset + 8 * SAMPLE_RATE, offset + 9 * SAMPLE_RATE, 320)
        cut = min(candidates, key=lambda point: float(np.mean(audio[point - 160:point + 160] ** 2)))
        chunks, offset = [*chunks, (offset, audio[offset:cut])], cut
    return [*chunks, (offset, audio[offset:])]


def recognized_phones(recognizer, audio):
    result = []
    for offset, chunk in audio_chunks(audio):
        phones = recognizer.recognize(chunk)
        seconds = offset / SAMPLE_RATE
        # A continuous-speech cut can alter boundary sounds: abstain on those phones.
        left_cut = offset > 0 and float(np.sqrt(np.mean(chunk[:320] ** 2))) > 0.01
        right_cut = offset + len(chunk) < len(audio) and float(np.sqrt(np.mean(chunk[-320:] ** 2))) > 0.01
        adjusted = [{**phone, "start": phone["start"] + seconds, "end": phone["end"] + seconds,
                     "confidence": 0.0 if ((left_cut and phone["start"] < .15) or
                                            (right_cut and phone["end"] > len(chunk) / SAMPLE_RATE - .15))
                     else phone["confidence"]} for phone in phones]
        result = [*result, *adjusted]
    return result


def lexical_evidence(reference, recognized):
    expected = [word.lower().replace("’", "'") for word in reference]
    heard = word_tokens(recognized)
    normalized = [word.lower().replace("’", "'") for word in heard]
    errors, additions = {}, []
    for operation, start, end, heard_start, heard_end in SequenceMatcher(None, expected, normalized, autojunk=False).get_opcodes():
        if operation == "delete":
            errors = {**errors, **{index: "Omission" for index in range(start, end)}}
        elif operation == "replace":
            errors = {**errors, **{index: "Mispronunciation" for index in range(start, end)}}
        elif operation == "insert":
            additions = [*additions, *heard[heard_start:heard_end]]
    return errors, additions


def word_result(item, lexical_error=None):
    status = item["status"]
    error = {"matched": "None", "review": "Mispronunciation", "uncertain": "Unknown"}[status]
    if lexical_error == "Omission" and not item["heardPhones"]:
        status, error = "review", "Omission"
    # A lexical substitution can be an ASR hallucination. It must not turn
    # uncertain acoustic evidence into a pronunciation-error claim.
    return {"word": item["text"], "accuracy": None, "errorType": error, "phonemes": [],
            "comparison": {"status": status, "expected": item["expectedPhones"], "heard": item["heardPhones"]}}


class Assessor:
    def __init__(self, asr, phonemes, expected=None, align=None):
        from phonemes import expected_words, align_words
        self.asr, self.phonemes = asr, phonemes
        self.expected = expected or expected_words
        self.align = align or align_words

    def assess(self, request):
        empty = {"id": request.request_id, "provider": "local", "locale": "en-US",
                 "referenceText": request.reference_text, "kind": request.kind,
                 "status": "unrecognized", "recognizedText": "", "words": [],
                 "scores": {key: None for key in ("accuracy", "fluency", "completeness", "pronunciation")},
                 "comparison": {"status": "uncertain", "method": "phoneme-comparison-v1"}}
        if len(request.audio) < .2 * SAMPLE_RATE:
            return empty
        transcript = self.asr.transcribe(request.audio)
        if transcript["status"] == "no_speech":
            return empty
        heard = recognized_phones(self.phonemes, request.audio)
        if not heard or len(heard) > 500:
            return {**empty, "recognizedText": display_text(transcript["text"])}
        aligned = self.align(self.expected(request.reference_text), heard)
        errors, additions = ({}, [])
        if request.kind == "sentence" and transcript["status"] == "recognized":
            errors, additions = lexical_evidence([word["text"] for word in aligned], transcript["text"])
        words = [word_result(word, errors.get(index)) for index, word in enumerate(aligned)]
        words = [*words, *[{"word": word, "accuracy": None, "errorType": "Insertion", "phonemes": []}
                          for word in additions]][:120]
        statuses = [word.get("comparison", {}).get("status", "review") for word in words]
        status = "review" if "review" in statuses else "matched" if statuses and all(s == "matched" for s in statuses) else "uncertain"
        return {**empty, "status": "assessed", "recognizedText": display_text(transcript["text"]), "words": words,
                "comparison": {"status": status, "method": "phoneme-comparison-v1"}}
