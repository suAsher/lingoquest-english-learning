import { z } from "zod";
import { HttpError } from "./errors.mjs";

const invalid = () =>
  new HttpError(
    502,
    "PRONUNCIATION_INVALID_RESULT",
    "校验服务未返回可靠结果，请稍后重新跟读。",
  );
const unavailable = () =>
  new HttpError(
    503,
    "PRONUNCIATION_UNAVAILABLE",
    "跟读校验暂时不可用，请稍后重试。",
  );
const safeText = (max) =>
  z
    .string()
    .max(max)
    .regex(/^[^\u0000-\u001f\u007f]*$/u);
const status = z.enum(["matched", "review", "uncertain"]);
const phones = z.array(safeText(30).min(1)).max(100);
const wordSchema = z.strictObject({
  word: safeText(100).min(1),
  accuracy: z.null(),
  errorType: z.enum([
    "None",
    "Mispronunciation",
    "Omission",
    "Insertion",
    "Unknown",
  ]),
  phonemes: z.array(z.never()).max(0),
  comparison: z
    .strictObject({ status, expected: phones, heard: phones })
    .optional(),
});
const resultSchema = z.strictObject({
  id: z.string(),
  provider: z.literal("local"),
  locale: z.literal("en-US"),
  referenceText: safeText(500),
  recognizedText: safeText(2000),
  kind: z.enum(["word", "sentence"]),
  status: z.enum(["assessed", "unrecognized"]),
  scores: z.strictObject({
    accuracy: z.null(),
    fluency: z.null(),
    completeness: z.null(),
    pronunciation: z.null(),
  }),
  words: z.array(wordSchema).max(120),
  comparison: z.strictObject({
    status,
    method: z.literal("phoneme-comparison-v1"),
  }),
});

/** Local evidence is deliberately not represented as calibrated pronunciation scores. */
export function mapLocalResult(payload, input) {
  const parsed = resultSchema.safeParse(payload);
  if (!parsed.success) throw invalid();
  const result = parsed.data;
  if (
    result.id !== input.requestId ||
    result.referenceText !== input.referenceText ||
    result.kind !== input.kind
  )
    throw invalid();
  if (result.status === "unrecognized") {
    if (result.words.length || result.comparison.status !== "uncertain")
      throw invalid();
  } else if (!result.words.length) throw invalid();
  for (const word of result.words) {
    if (
      word.comparison?.status === "matched" &&
      (word.errorType !== "None" ||
        !word.comparison.expected.length ||
        word.comparison.expected.length !== word.comparison.heard.length ||
        word.comparison.expected.some(
          (phone, index) => phone !== word.comparison.heard[index],
        ))
    )
      throw invalid();
  }
  if (
    result.comparison.status === "matched" &&
    result.words.some(
      (word) =>
        word.errorType !== "None" || word.comparison?.status !== "matched",
    )
  )
    throw invalid();
  return result;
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
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw invalid();
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function requestLocal(input, fetchImpl, signal) {
  const response = await fetchImpl("http://127.0.0.1:8790/assess", {
    method: "POST",
    redirect: "error",
    signal,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      requestId: input.requestId,
      referenceText: input.referenceText,
      kind: input.kind,
      audioBase64: input.audio.toString("base64"),
      consentVersion: "local-pronunciation-v1",
    }),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 429)
      throw new HttpError(
        429,
        "PRONUNCIATION_BUSY",
        "校验正在处理中，请稍后再试。",
      );
    throw unavailable();
  }
  return mapLocalResult(await readBoundedResponse(response), input);
}

/** The worker retains its own busy lock until CPU inference has really stopped. */
export async function assessLocal(
  _config,
  input,
  { fetchImpl = fetch, signal, timeoutMs = 55000 } = {},
) {
  const controller = new AbortController();
  const canceled = new HttpError(
    409,
    "PRONUNCIATION_CANCELED",
    "本次校验已取消。",
  );
  let rejectAborted;
  const aborted = new Promise((_, reject) => {
    rejectAborted = reject;
  });
  const abort = () => {
    controller.abort();
    rejectAborted(canceled);
  };
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => {
    controller.abort();
    rejectAborted(
      new HttpError(
        504,
        "PRONUNCIATION_TIMEOUT",
        "校验等待超时，请稍后重新跟读。",
      ),
    );
  }, timeoutMs);
  try {
    if (signal?.aborted) throw canceled;
    return await Promise.race([
      requestLocal(input, fetchImpl, controller.signal),
      aborted,
    ]);
  } catch (error) {
    controller.abort();
    if (error instanceof HttpError) throw error;
    throw unavailable();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
