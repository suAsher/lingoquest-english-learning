"""Strict local worker boundary; audio and reference exist only in memory."""
import base64
import binascii
from dataclasses import dataclass
import re
import struct
import unicodedata

import numpy as np

MAX_BODY_BYTES = 1_400_000
MAX_AUDIO_BYTES = 44 + 30 * 32000
UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\Z")


class InvalidRequest(ValueError):
    pass


@dataclass(frozen=True)
class AssessmentInput:
    request_id: str
    reference_text: str
    kind: str
    audio: np.ndarray


def word_tokens(text):
    def letter(char):
        return ("LATIN" in unicodedata.name(char, "") or
                unicodedata.category(char).startswith("M") or char.isdecimal())

    words, current = [], ""
    for index, char in enumerate(text):
        if letter(char) or (char in "'’" and current and index + 1 < len(text) and letter(text[index + 1])):
            current += char
        elif current:
            words, current = [*words, current], ""
    return [*words, current] if current else words


def decode_audio(encoded):
    if not isinstance(encoded, str) or len(encoded) > ((MAX_AUDIO_BYTES + 2) // 3) * 4:
        raise InvalidRequest()
    try:
        audio = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise InvalidRequest() from None
    if not 3244 <= len(audio) <= MAX_AUDIO_BYTES or base64.b64encode(audio).decode() != encoded:
        raise InvalidRequest()
    expected = (b"RIFF", len(audio) - 8, b"WAVE", b"fmt ", 16, 1, 1, 16000,
                32000, 2, 16, b"data", len(audio) - 44)
    if len(audio) % 2 or struct.unpack("<4sI4s4sIHHIIHH4sI", audio[:44]) != expected:
        raise InvalidRequest()
    samples = np.frombuffer(audio[44:], dtype="<i2").astype(np.float32) / 32768.0
    samples.flags.writeable = False
    return samples


def parse_request(body):
    keys = {"requestId", "referenceText", "kind", "audioBase64", "consentVersion"}
    if not isinstance(body, dict) or set(body) != keys:
        raise InvalidRequest()
    if not isinstance(body["requestId"], str) or not UUID.fullmatch(body["requestId"]):
        raise InvalidRequest()
    if body["kind"] not in ("word", "sentence") or body["consentVersion"] != "local-pronunciation-v1":
        raise InvalidRequest()
    reference = body["referenceText"]
    if (not isinstance(reference, str) or not reference.strip() or len(reference) > 500 or
            any(ord(char) < 32 or ord(char) == 127 for char in reference) or
            not re.search(r"[a-z]", reference, re.I)):
        raise InvalidRequest()
    words = word_tokens(reference)
    if (not 1 <= len(words) <= 60 or any(len(word) > 100 for word in words) or
            (body["kind"] == "word" and len(words) != 1)):
        raise InvalidRequest()
    return AssessmentInput(body["requestId"], reference, body["kind"], decode_audio(body["audioBase64"]))
