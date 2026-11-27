import { HttpError } from "./errors.mjs";

const MAX_AUDIO_BYTES = 44 + 30 * 32000;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const invalid = () =>
  new HttpError(
    400,
    "PRONUNCIATION_INVALID",
    "请提交30秒以内的单词或短句录音，并确认已同意评测。",
  );

function validateAudio(value) {
  if (
    typeof value !== "string" ||
    value.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4 ||
    value.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      value,
    )
  )
    throw invalid();
  const audio = Buffer.from(value, "base64");
  if (
    audio.length < 44 + 3200 ||
    audio.length > MAX_AUDIO_BYTES ||
    audio.toString("base64") !== value ||
    audio.toString("ascii", 0, 4) !== "RIFF" ||
    audio.toString("ascii", 8, 16) !== "WAVEfmt " ||
    audio.toString("ascii", 36, 40) !== "data" ||
    audio.readUInt32LE(4) !== audio.length - 8 ||
    audio.readUInt32LE(16) !== 16 ||
    audio.readUInt16LE(20) !== 1 ||
    audio.readUInt16LE(22) !== 1 ||
    audio.readUInt32LE(24) !== 16000 ||
    audio.readUInt32LE(28) !== 32000 ||
    audio.readUInt16LE(32) !== 2 ||
    audio.readUInt16LE(34) !== 16 ||
    audio.readUInt32LE(40) !== audio.length - 44 ||
    (audio.length - 44) % 2
  )
    throw invalid();
  let energy = 0;
  for (let offset = 44; offset < audio.length; offset += 2) {
    const sample = audio.readInt16LE(offset) / 32768;
    energy += sample * sample;
  }
  if (Math.sqrt(energy / ((audio.length - 44) / 2)) < 0.0005)
    throw new HttpError(
      400,
      "PRONUNCIATION_SILENCE",
      "没有检测到足够清晰的声音，请靠近麦克风重新跟读。",
    );
  return { audio, seconds: Math.ceil((audio.length - 44) / 32000) };
}

export function validatePronunciationRequest(body, provider = "azure") {
  const keys = [
    "requestId",
    "referenceText",
    "kind",
    "audioBase64",
    "consentVersion",
  ];
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !keys.includes(key)) ||
    typeof body.requestId !== "string" ||
    !UUID.test(body.requestId) ||
    !["azure", "local"].includes(provider) ||
    body.consentVersion !== `${provider}-pronunciation-v1` ||
    !["word", "sentence"].includes(body.kind)
  )
    throw invalid();
  const reference = body.referenceText;
  if (
    typeof reference !== "string" ||
    !reference.trim() ||
    reference.length > 500 ||
    /[\u0000-\u001f\u007f]/.test(reference) ||
    !/[a-z]/i.test(reference)
  )
    throw invalid();
  const words =
    reference.match(
      /[\p{Script=Latin}\p{M}\d]+(?:['’][\p{Script=Latin}\p{M}\d]+)*/gu,
    ) ?? [];
  if (
    !words.length ||
    words.length > 60 ||
    (provider === "local" && words.some((word) => word.length > 100)) ||
    (body.kind === "word" && words.length !== 1)
  )
    throw invalid();
  return {
    requestId: body.requestId,
    referenceText: reference,
    kind: body.kind,
    ...validateAudio(body.audioBase64),
  };
}
