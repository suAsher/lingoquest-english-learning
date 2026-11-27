import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readPronunciationConfig } from "../pronunciation-config.mjs";
import { validatePronunciationRequest } from "../pronunciation-validation.mjs";
import {
  mapLocalResult,
  assessLocal,
} from "../pronunciation-local-provider.mjs";

function input() {
  return {
    requestId: randomUUID(),
    referenceText: "Hello",
    kind: "word",
    audio: Buffer.from("validated audio"),
  };
}
function result(value) {
  return {
    id: value.requestId,
    provider: "local",
    locale: "en-US",
    referenceText: value.referenceText,
    kind: value.kind,
    recognizedText: "Hello",
    status: "assessed",
    scores: {
      accuracy: null,
      fluency: null,
      completeness: null,
      pronunciation: null,
    },
    comparison: { status: "matched", method: "phoneme-comparison-v1" },
    words: [
      {
        word: "Hello",
        accuracy: null,
        errorType: "None",
        phonemes: [],
        comparison: {
          status: "matched",
          expected: ["h", "ə", "l", "oʊ"],
          heard: ["h", "ə", "l", "oʊ"],
        },
      },
    ],
  };
}

test("explicit local configuration enables without cloud account; unknown providers fail closed", () => {
  const env = {
    LINGOQUEST_PRONUNCIATION_PROVIDER: "local",
    LINGOQUEST_PRONUNCIATION_ENABLED: "true",
  };
  assert.deepEqual(readPronunciationConfig(env), {
    enabled: true,
    provider: "local",
    monthlySeconds: 14400,
    userDailyRequests: 60,
  });
  assert.equal(readPronunciationConfig({}).provider, "azure");
  assert.equal(
    readPronunciationConfig({
      ...env,
      LINGOQUEST_PRONUNCIATION_ENABLED: "false",
    }).enabled,
    false,
  );
  for (const provider of ["", "http://evil.test", "LOCAL", "openai"])
    assert.throws(() =>
      readPronunciationConfig({
        ...env,
        LINGOQUEST_PRONUNCIATION_PROVIDER: provider,
      }),
    );
  assert.throws(() =>
    validatePronunciationRequest(
      { consentVersion: "azure-pronunciation-v1" },
      "local",
    ),
  );
});

test("local results are bound to request and contain discrete phonetic evidence without scores", () => {
  const value = input(),
    data = result(value);
  assert.deepEqual(mapLocalResult(data, value), data);
  const unknown = {
    ...data,
    status: "unrecognized",
    recognizedText: "",
    words: [],
    comparison: { ...data.comparison, status: "uncertain" },
  };
  assert.deepEqual(mapLocalResult(unknown, value), unknown);
  for (const mutate of [
    () => null,
    (v) => ({ ...v, id: randomUUID() }),
    (v) => ({ ...v, referenceText: "Another target" }),
    (v) => ({ ...v, kind: "sentence" }),
    (v) => ({ ...v, provider: "azure" }),
    (v) => ({ ...v, locale: "zh-CN" }),
    (v) => ({ ...v, scores: { ...v.scores, accuracy: 100 } }),
    (v) => ({ ...v, recognizedText: "x".repeat(2001) }),
    (v) => ({ ...v, recognizedText: "private\u0000" }),
    (v) => ({ ...v, words: Array(121).fill(v.words[0]) }),
    (v) => ({ ...v, words: [] }),
    (v) => ({ ...v, words: [{ ...v.words[0], accuracy: 99 }] }),
    (v) => ({ ...v, words: [{ ...v.words[0], errorType: "Unknown" }] }),
    (v) => ({ ...v, words: [{ ...v.words[0], comparison: undefined }] }),
    (v) => ({
      ...v,
      words: [
        {
          ...v.words[0],
          comparison: {
            ...v.words[0].comparison,
            heard: ["h", "ə", "l", "aɪ"],
          },
        },
      ],
    }),
    (v) => ({
      ...v,
      words: [
        {
          ...v.words[0],
          comparison: { ...v.words[0].comparison, heard: ["h", "ə", "l"] },
        },
      ],
    }),
    (v) => ({
      ...v,
      words: [
        {
          ...v.words[0],
          comparison: { ...v.words[0].comparison, expected: [] },
        },
      ],
    }),
    (v) => ({
      ...v,
      words: [
        {
          ...v.words[0],
          comparison: { ...v.words[0].comparison, heard: ["a".repeat(31)] },
        },
      ],
    }),
    (v) => ({ ...v, status: "unrecognized" }),
    (v) => ({ ...v, comparison: { ...v.comparison, method: "asr-score" } }),
    (v) => ({ ...v, internalLog: "private metadata" }),
  ])
    assert.throws(() => mapLocalResult(mutate(data), value), {
      code: "PRONUNCIATION_INVALID_RESULT",
    });
  assert.equal(data.scores.accuracy, null);
});

test("loopback transport fixes destination, forwards only bounded input, and does not follow redirects", async () => {
  const value = input();
  let calls = 0;
  const actual = await assessLocal({}, value, {
    fetchImpl: async (url, options) => {
      calls++;
      assert.equal(url, "http://127.0.0.1:8790/assess");
      assert.equal(options.redirect, "error");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(options.body), {
        requestId: value.requestId,
        referenceText: value.referenceText,
        kind: value.kind,
        audioBase64: value.audio.toString("base64"),
        consentVersion: "local-pronunciation-v1",
      });
      return Response.json(result(value));
    },
  });
  assert.equal(calls, 1);
  assert.deepEqual(actual, result(value));
});

test("worker busy, failures, oversized streams and malformed output stay bounded and private", async () => {
  const value = input();
  for (const [response, code] of [
    [
      new Response("private worker output", { status: 429 }),
      "PRONUNCIATION_BUSY",
    ],
    [
      new Response("private worker output", { status: 503 }),
      "PRONUNCIATION_UNAVAILABLE",
    ],
    [
      new Response("private worker output", { status: 302 }),
      "PRONUNCIATION_UNAVAILABLE",
    ],
    [new Response("not JSON"), "PRONUNCIATION_INVALID_RESULT"],
    [new Response("x".repeat(262145)), "PRONUNCIATION_INVALID_RESULT"],
    [
      new Response("{}", { headers: { "content-length": "262145" } }),
      "PRONUNCIATION_INVALID_RESULT",
    ],
    [new Response(null), "PRONUNCIATION_INVALID_RESULT"],
  ])
    await assert.rejects(
      assessLocal({}, value, { fetchImpl: async () => response }),
      (error) => {
        assert.equal(error.code, code);
        assert.equal(error.message.includes("private"), false);
        return true;
      },
    );
  await assert.rejects(
    assessLocal({}, value, {
      fetchImpl: async () => {
        throw Error("private socket path");
      },
    }),
    { code: "PRONUNCIATION_UNAVAILABLE" },
  );
});

test("local timeout and cancellation settle without retry, including before a request starts", async () => {
  const value = input();
  await assert.rejects(
    assessLocal({}, value, {
      timeoutMs: 5,
      fetchImpl: () => new Promise(() => {}),
    }),
    { code: "PRONUNCIATION_TIMEOUT" },
  );
  let calls = 0,
    signal;
  const controller = new AbortController();
  const pending = assessLocal({}, value, {
    signal: controller.signal,
    fetchImpl: async (_url, options) => {
      calls++;
      signal = options.signal;
      return new Promise(() => {});
    },
  });
  controller.abort();
  await assert.rejects(pending, { code: "PRONUNCIATION_CANCELED" });
  assert.equal(signal.aborted, true);
  await assert.rejects(
    assessLocal({}, value, {
      signal: controller.signal,
      fetchImpl: async () => {
        calls++;
      },
    }),
    { code: "PRONUNCIATION_CANCELED" },
  );
  assert.equal(calls, 1);
});
