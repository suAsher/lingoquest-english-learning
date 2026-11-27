import { HttpError } from "./errors.mjs";

const invalid = () =>
  new HttpError(
    502,
    "PRONUNCIATION_INVALID_RESULT",
    "评测服务未返回可靠结果，请稍后重新跟读。",
  );
const object = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};
const text = (value, max) =>
  typeof value === "string" &&
  value.length <= max &&
  !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)
    ? value
    : "";
const score = (value) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 100
    ? value
    : null;
const dimension = (row, key) =>
  score(row[key] ?? object(row.PronunciationAssessment)[key]);
const errorTypes = ["None", "Mispronunciation", "Omission", "Insertion"];

function mapWord(value) {
  const row = object(value),
    word = text(row.Word, 100);
  if (
    !word ||
    (row.Phonemes !== undefined &&
      (!Array.isArray(row.Phonemes) || row.Phonemes.length > 100))
  )
    throw invalid();
  const error = row.ErrorType ?? object(row.PronunciationAssessment).ErrorType;
  return {
    word,
    accuracy: dimension(row, "AccuracyScore"),
    errorType: errorTypes.includes(error) ? error : "Unknown",
    phonemes: (row.Phonemes ?? []).map((value) => {
      const phoneme = object(value),
        name = text(phoneme.Phoneme, 30);
      if (!name) throw invalid();
      return { phoneme: name, accuracy: dimension(phoneme, "AccuracyScore") };
    }),
  };
}

/** REST uses flat scores; SDK-shaped nested scores are accepted without inferring missing values. */
export function mapAzureResult(payload, input) {
  const value = object(payload),
    state = value.RecognitionStatus;
  const noSpeech = [
    "NoMatch",
    "InitialSilenceTimeout",
    "BabbleTimeout",
    "EndOfDictation",
  ].includes(state);
  if (state !== "Success" && !noSpeech) throw invalid();
  const row = object(Array.isArray(value.NBest) ? value.NBest[0] : null);
  const recognizedText = noSpeech
    ? ""
    : text(row.Display ?? row.Lexical ?? value.DisplayText, 2000);
  if (
    row.Words !== undefined &&
    (!Array.isArray(row.Words) || row.Words.length > 120)
  )
    throw invalid();
  const words = noSpeech ? [] : (row.Words ?? []).map(mapWord);
  const scores = {
    accuracy: dimension(row, "AccuracyScore"),
    fluency: dimension(row, "FluencyScore"),
    completeness: dimension(row, "CompletenessScore"),
    pronunciation: dimension(row, "PronScore"),
  };
  const assessed =
    !noSpeech &&
    Boolean(recognizedText.trim()) &&
    (Object.values(scores).some((value) => value !== null) ||
      words.some((word) => word.accuracy !== null));
  return {
    id: input.requestId,
    provider: "azure",
    locale: "en-US",
    referenceText: input.referenceText,
    recognizedText,
    kind: input.kind,
    status: assessed ? "assessed" : "unrecognized",
    scores: assessed
      ? scores
      : {
          accuracy: null,
          fluency: null,
          completeness: null,
          pronunciation: null,
        },
    words: assessed ? words : [],
  };
}

async function readBoundedResponse(response) {
  if (Number(response.headers.get("content-length")) > 262144 || !response.body)
    throw invalid();
  const reader = response.body.getReader();
  let bytes = 0,
    chunks = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 262144) throw invalid();
      chunks = [...chunks, Buffer.from(value)];
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Official short-audio REST contract (30 s pronunciation maximum):
// https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-speech-to-text-short
export async function assessAzure(
  config,
  input,
  { fetchImpl = fetch, signal, timeoutMs = 20000 } = {},
) {
  const controller = new AbortController();
  const timeoutError = new HttpError(
    504,
    "PRONUNCIATION_TIMEOUT",
    "评测等待超时，请稍后重新跟读。",
  );
  const canceled = new HttpError(
    409,
    "PRONUNCIATION_CANCELED",
    "本次评测已取消。",
  );
  let timer, rejectAborted;
  const aborted = new Promise((_, reject) => {
    rejectAborted = reject;
  });
  const abort = () => {
    controller.abort();
    rejectAborted(canceled);
  };
  signal?.addEventListener("abort", abort, { once: true });
  timer = setTimeout(() => {
    controller.abort();
    rejectAborted(timeoutError);
  }, timeoutMs);
  const request = async () => {
    if (signal?.aborted) throw canceled;
    const parameters = {
      ReferenceText: input.referenceText,
      GradingSystem: "HundredMark",
      Granularity: "Phoneme",
      Dimension: "Comprehensive",
      EnableMiscue: true,
      EnableProsodyAssessment: false,
    };
    const url = `https://${config.resourceName}.cognitiveservices.azure.com/stt/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;
    const response = await fetchImpl(url, {
      method: "POST",
      redirect: "error",
      signal: controller.signal,
      body: input.audio,
      headers: {
        "Ocp-Apim-Subscription-Key": config.key,
        Accept: "application/json",
        "Content-Type": "audio/wav; codecs=audio/pcm; samplerate=16000",
        "Pronunciation-Assessment": Buffer.from(
          JSON.stringify(parameters),
        ).toString("base64"),
      },
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new HttpError(
        503,
        "PRONUNCIATION_UNAVAILABLE",
        "评测服务暂不可用或免费额度已用完，请稍后再试。",
      );
    }
    return mapAzureResult(await readBoundedResponse(response), input);
  };
  try {
    return await Promise.race([request(), aborted]);
  } catch (error) {
    controller.abort();
    if (error instanceof HttpError) throw error;
    throw invalid();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
