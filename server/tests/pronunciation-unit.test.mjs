import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readConfig } from "../config.mjs";
import { validatePronunciationRequest } from "../pronunciation-validation.mjs";
import { mapAzureResult, assessAzure } from "../pronunciation-provider.mjs";

export function audio(seconds = 1, amplitude = 3000) {
  const samples = Math.round(seconds * 16000),
    data = Buffer.alloc(44 + samples * 2);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(16000, 24);
  data.writeUInt32LE(32000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i++)
    data.writeInt16LE(Math.round(Math.sin(i * 0.1) * amplitude), 44 + i * 2);
  return data;
}
export const request = (overrides = {}) => ({
  requestId: randomUUID(),
  referenceText: "Good morning.",
  kind: "sentence",
  consentVersion: "azure-pronunciation-v1",
  audioBase64: audio().toString("base64"),
  ...overrides,
});
const environment = {
  LINGOQUEST_PRONUNCIATION_ENABLED: "true",
  LINGOQUEST_SPEECH_F0_CONFIRMED: "true",
  LINGOQUEST_SPEECH_RESOURCE_NAME: "isolated-test",
  LINGOQUEST_SPEECH_KEY: "a".repeat(32),
};
export const result = () => ({
  RecognitionStatus: "Success",
  NBest: [
    {
      Display: "Good morning.",
      AccuracyScore: 82,
      FluencyScore: 75,
      CompletenessScore: 100,
      PronScore: 80,
      Words: [
        {
          Word: "good",
          AccuracyScore: 91,
          ErrorType: "None",
          Phonemes: [{ Phoneme: "g", AccuracyScore: 93 }],
        },
        {
          Word: "morning",
          PronunciationAssessment: {
            AccuracyScore: 65,
            ErrorType: "Mispronunciation",
          },
          Phonemes: [
            { Phoneme: "m", PronunciationAssessment: { AccuracyScore: 72 } },
          ],
        },
      ],
    },
  ],
});

test("pronunciation is disabled by default and only explicit bounded F0 configuration enables it", () => {
  assert.equal(readConfig({}).pronunciation.enabled, false);
  assert.equal(readConfig(environment).pronunciation.enabled, true);
  for (const [key, value] of Object.entries({
    LINGOQUEST_SPEECH_F0_CONFIRMED: "false",
    LINGOQUEST_SPEECH_RESOURCE_NAME: "https://evil.test/path",
    LINGOQUEST_SPEECH_KEY: "bad\nheader",
    LINGOQUEST_PRONUNCIATION_MONTHLY_SECONDS: "14401",
    LINGOQUEST_PRONUNCIATION_USER_DAILY_REQUESTS: "61",
    LINGOQUEST_PRONUNCIATION_ENABLED: "yes",
  }))
    assert.throws(() => readConfig({ ...environment, [key]: value }));
});
test("request validates consent, exact reference, mode, canonical bounded WAV and real duration", () => {
  const input = request();
  const valid = validatePronunciationRequest(input);
  assert.equal(valid.referenceText, input.referenceText);
  assert.equal(valid.seconds, 1);
  assert.equal(valid.audio.length, 32044);
  assert.equal(
    validatePronunciationRequest(
      request({ audioBase64: audio(30).toString("base64") }),
    ).seconds,
    30,
  );
  assert.equal(
    validatePronunciationRequest(
      request({ kind: "word", referenceText: "I'm" }),
    ).kind,
    "word",
  );
  for (const override of [
    { consentVersion: "" },
    { kind: "paragraph" },
    { referenceText: " " },
    { referenceText: "中午" },
    { kind: "word", referenceText: "good morning" },
    { referenceText: "a ".repeat(61) },
    { referenceText: "a".repeat(501) },
    { referenceText: "hello\u0000" },
    { requestId: "invalid" },
    { audioBase64: "%%%=" },
    { audioBase64: "AAAA" },
    { audioBase64: audio(30.1).toString("base64") },
    { audioBase64: audio(0.05).toString("base64") },
    { extra: true },
  ])
    assert.throws(() => validatePronunciationRequest(request(override)));
  for (const [offset, value] of [
    [20, 3],
    [22, 2],
    [24, 44100],
    [28, 16000],
    [32, 4],
    [34, 8],
    [40, 2],
    [4, 100],
  ]) {
    const malformed = audio();
    malformed.writeUInt16LE(value, offset);
    assert.throws(() =>
      validatePronunciationRequest(
        request({ audioBase64: malformed.toString("base64") }),
      ),
    );
  }
  assert.throws(
    () =>
      validatePronunciationRequest(
        request({ audioBase64: audio(1, 0).toString("base64") }),
      ),
    { code: "PRONUNCIATION_SILENCE" },
  );
});
test("local reference rejects words that cannot fit bounded per-word feedback before spending quota", () => {
  const body = (length) =>
    request({
      consentVersion: "local-pronunciation-v1",
      referenceText: "a".repeat(length),
      kind: "word",
    });
  assert.equal(
    validatePronunciationRequest(body(100), "local").referenceText.length,
    100,
  );
  assert.throws(() => validatePronunciationRequest(body(101), "local"), {
    code: "PRONUNCIATION_INVALID",
  });
  assert.throws(
    () =>
      validatePronunciationRequest(
        {
          ...body(101),
          kind: "sentence",
          referenceText: `Hello ${"a".repeat(101)}`,
        },
        "local",
      ),
    { code: "PRONUNCIATION_INVALID" },
  );
});
test("malformed and incomplete upstream evidence never becomes a passing score", () => {
  const input = request();
  for (const payload of [
    null,
    {
      RecognitionStatus: "Success",
      NBest: [{ Display: "hello", Words: "bad" }],
    },
    {
      RecognitionStatus: "Success",
      NBest: [{ Words: Array(121).fill({ Word: "a" }) }],
    },
    {
      RecognitionStatus: "Success",
      NBest: [{ Display: "hello", Words: [{ Word: "" }] }],
    },
    {
      RecognitionStatus: "Success",
      NBest: [
        {
          Display: "hello",
          Words: [{ Word: "hello", Phonemes: [{ Phoneme: "" }] }],
        },
      ],
    },
  ])
    assert.throws(() => mapAzureResult(payload, input));
  const empty = mapAzureResult(
    { RecognitionStatus: "Success", NBest: [{ AccuracyScore: 100 }] },
    input,
  );
  assert.equal(empty.status, "unrecognized");
  assert.equal(empty.recognizedText, "");
  assert.equal(empty.scores.accuracy, null);
});
test("cancellation before and during a provider call rejects without retry", async () => {
  const config = readConfig(environment).pronunciation,
    input = validatePronunciationRequest(request());
  const already = new AbortController();
  already.abort();
  let calls = 0;
  await assert.rejects(
    assessAzure(config, input, {
      signal: already.signal,
      fetchImpl: async () => {
        calls++;
      },
    }),
    { code: "PRONUNCIATION_CANCELED" },
  );
  assert.equal(calls, 0);
  const controller = new AbortController();
  const pending = assessAzure(config, input, {
    signal: controller.signal,
    fetchImpl: async () => {
      calls++;
      return new Promise(() => {});
    },
  });
  controller.abort();
  await assert.rejects(pending, { code: "PRONUNCIATION_CANCELED" });
  assert.equal(calls, 1);
});
test("Azure flat REST and nested SDK scores are mapped without invented values", () => {
  const input = request();
  const mapped = mapAzureResult(result(), input);
  assert.equal(mapped.status, "assessed");
  assert.equal(mapped.scores.accuracy, 82);
  assert.equal(mapped.words[1].accuracy, 65);
  assert.equal(mapped.words[1].phonemes[0].accuracy, 72);
  assert.equal(mapped.referenceText, input.referenceText);
  const nested = mapAzureResult(
    {
      RecognitionStatus: "Success",
      NBest: [
        {
          Display: "Good.",
          PronunciationAssessment: { AccuracyScore: 50 },
          Words: [
            { Word: "good", ErrorType: "unsupported", AccuracyScore: 999 },
          ],
        },
      ],
    },
    input,
  );
  assert.equal(nested.scores.accuracy, 50);
  assert.equal(nested.scores.fluency, null);
  assert.equal(nested.words[0].accuracy, null);
  assert.equal(nested.words[0].errorType, "Unknown");
  for (const payload of [
    { RecognitionStatus: "NoMatch" },
    { RecognitionStatus: "InitialSilenceTimeout" },
    { RecognitionStatus: "Success", NBest: [{ Display: "hello" }] },
  ]) {
    const value = mapAzureResult(payload, input);
    assert.equal(value.status, "unrecognized");
    assert.ok(Object.values(value.scores).every((v) => v === null));
  }
  assert.throws(() => mapAzureResult({ RecognitionStatus: "unknown" }, input));
});
test("Azure adapter fixes destination, requests acoustic details without paid prosody, bounds response and errors", async () => {
  const config = readConfig(environment).pronunciation;
  const input = validatePronunciationRequest(request());
  let calls = 0;
  const mapped = await assessAzure(config, input, {
    fetchImpl: async (url, options) => {
      calls++;
      assert.equal(
        new URL(url).hostname,
        "isolated-test.cognitiveservices.azure.com",
      );
      assert.equal(new URL(url).searchParams.get("format"), "detailed");
      const parameters = JSON.parse(
        Buffer.from(
          options.headers["Pronunciation-Assessment"],
          "base64",
        ).toString(),
      );
      assert.equal(parameters.Granularity, "Phoneme");
      assert.equal(parameters.EnableMiscue, true);
      assert.notEqual(parameters.EnableProsodyAssessment, true);
      assert.equal(parameters.ReferenceText, input.referenceText);
      assert.equal(options.redirect, "error");
      assert.ok(Buffer.isBuffer(options.body));
      return new Response(JSON.stringify(result()));
    },
  });
  assert.equal(calls, 1);
  assert.equal(mapped.status, "assessed");
  for (const response of [
    new Response("private key body", { status: 401 }),
    new Response("{}", { status: 429 }),
    new Response("invalid json"),
    new Response("x".repeat(300000)),
    new Response("{}", { headers: { "content-length": "300000" } }),
  ])
    await assert.rejects(
      assessAzure(config, input, { fetchImpl: async () => response }),
      (e) => !e.message.includes("private key body"),
    );
  await assert.rejects(
    assessAzure(config, input, {
      fetchImpl: async () => {
        throw Error("private secret");
      },
    }),
    (e) => !e.message.includes("private secret"),
  );
  await assert.rejects(
    assessAzure(config, input, {
      timeoutMs: 5,
      fetchImpl: () => new Promise(() => {}),
    }),
    { code: "PRONUNCIATION_TIMEOUT" },
  );
});
