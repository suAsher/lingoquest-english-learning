import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";
import { createPronunciationStore } from "../pronunciation-store.mjs";
import { initializePronunciation } from "../pronunciation.mjs";
import { EventEmitter } from "node:events";

function request(overrides = {}) {
  const data = Buffer.alloc(32044);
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
  data.writeUInt32LE(32000, 40);
  for (let i = 44; i < data.length; i += 2)
    data.writeInt16LE(i % 4 === 0 ? 3000 : -3000, i);
  return {
    requestId: randomUUID(),
    referenceText: "Good morning.",
    kind: "sentence",
    consentVersion: "azure-pronunciation-v1",
    audioBase64: data.toString("base64"),
    ...overrides,
  };
}
async function fixture(t, overrides = {}, fetchOverride) {
  let time = new Date("2026-11-11T00:00:00Z"),
    calls = 0;
  const config = {
    ...readConfig({
      LINGOQUEST_DATABASE: ":memory:",
      LINGOQUEST_PRONUNCIATION_ENABLED: "true",
      LINGOQUEST_SPEECH_F0_CONFIRMED: "true",
      LINGOQUEST_SPEECH_RESOURCE_NAME: "isolated-test",
      LINGOQUEST_SPEECH_KEY: "a".repeat(32),
      ...overrides,
    }),
    testPasswordHasher: {
      hash: async (v) => `test:${v}`,
      verify: async (v, hash) => hash === `test:${v}`,
    },
  };
  const app = await createApp({
    config,
    now: () => time,
    pronunciationFetch: async (...args) => {
      calls++;
      return fetchOverride
        ? fetchOverride(...args)
        : new Response(
            JSON.stringify({
              RecognitionStatus: "Success",
              NBest: [
                {
                  Display: "Good morning.",
                  AccuracyScore: 90,
                  Words: [
                    { Word: "Good", AccuracyScore: 90, ErrorType: "None" },
                  ],
                },
              ],
            }),
          );
    },
  });
  t.after(() => app.close());
  const base = { origin: config.origin, "x-lingoquest-request": "1" };
  async function register(name) {
    const result = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: base,
      payload: {
        email: `${name}@pronunciation.example.test`,
        name,
        password: "long isolated passphrase",
      },
    });
    assert.equal(result.statusCode, 200, result.body);
    const session = result.json().data;
    return {
      id: session.user.id,
      headers: {
        ...base,
        cookie: result.cookies.map((c) => `${c.name}=${c.value}`).join("; "),
        "x-account-id": session.user.id,
        "x-csrf-token": session.csrfToken,
      },
    };
  }
  const a = await register("alice"),
    b = await register("bob");
  return {
    app,
    db: app.context.db,
    config,
    a,
    b,
    calls: () => calls,
    advance: (ms) => {
      time = new Date(+time + ms);
    },
    call: (payload, who = a, headers = {}) =>
      app.inject({
        method: "POST",
        url: "/api/me/pronunciation/assess",
        payload,
        headers: { ...(who?.headers ?? base), ...headers },
      }),
    capabilities: (who = a) =>
      app.inject({
        method: "GET",
        url: "/api/me/pronunciation/capabilities",
        headers: who?.headers ?? base,
      }),
  };
}

test("assessment requires active bound identity, CSRF and origin; unavailable config never calls upstream", async (t) => {
  const h = await fixture(t, { LINGOQUEST_PRONUNCIATION_ENABLED: "false" });
  assert.equal((await h.capabilities(null)).statusCode, 401);
  const capabilities = await h.capabilities();
  assert.equal(capabilities.headers["cache-control"], "no-store");
  assert.deepEqual(capabilities.json().data, {
    enabled: false,
    reason: "not_configured",
    provider: "azure",
    locale: "en-US",
    maxSeconds: 30,
    maxReferenceChars: 500,
    maxWords: 60,
    consentVersion: "azure-pronunciation-v1",
  });
  assert.equal((await h.call(request(), null)).statusCode, 401);
  assert.equal(
    (await h.call(request(), h.a, { "x-account-id": h.b.id })).statusCode,
    409,
  );
  assert.equal(
    (await h.call(request(), h.a, { "x-csrf-token": "bad" })).statusCode,
    403,
  );
  assert.equal(
    (await h.call(request(), h.a, { origin: "https://evil.test" })).statusCode,
    403,
  );
  assert.equal(
    (await h.call(request())).json().error.code,
    "PRONUNCIATION_NOT_CONFIGURED",
  );
  assert.equal(h.calls(), 0);
});
test("real routes return acoustic provenance, deduplicate per account and persist only usage metadata", async (t) => {
  const h = await fixture(t);
  const body = request();
  const assessed = await h.call(body);
  assert.equal(assessed.statusCode, 200, assessed.body);
  assert.equal(assessed.json().data.scores.accuracy, 90);
  assert.equal(assessed.json().data.id, body.requestId);
  assert.equal(
    (await h.call(body)).json().error.code,
    "PRONUNCIATION_ALREADY_SUBMITTED",
  );
  assert.equal(
    (await h.call({ ...body, referenceText: "Other sentence." })).json().error
      .code,
    "PRONUNCIATION_REQUEST_CONFLICT",
  );
  assert.equal(h.calls(), 1);
  assert.equal((await h.call(body, h.b)).statusCode, 200);
  assert.equal(h.calls(), 2);
  const usage = JSON.stringify(
    h.db.prepare("SELECT * FROM pronunciation_usage").all(),
  );
  assert.equal(usage.includes(body.referenceText), false);
  assert.equal(usage.includes(body.audioBase64), false);
  assert.equal(usage.includes("AccuracyScore"), false);
  assert.equal(
    h.db.prepare("SELECT seconds FROM pronunciation_totals").get().seconds,
    2,
  );
});
test("invalid and silent audio spend no quota, oversized assessment JSON is rejected", async (t) => {
  const h = await fixture(t);
  assert.equal(
    (await h.call(request({ audioBase64: "invalid" }))).statusCode,
    400,
  );
  assert.equal(
    (await h.call(request({ audioBase64: "A".repeat(1500000) }))).statusCode,
    413,
  );
  assert.equal(h.calls(), 0);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_usage").get().n,
    0,
  );
});
test("user daily and independent monthly site limits survive errors and user erasure", async (t) => {
  const h = await fixture(
    t,
    {
      LINGOQUEST_PRONUNCIATION_USER_DAILY_REQUESTS: "1",
      LINGOQUEST_PRONUNCIATION_MONTHLY_SECONDS: "2",
    },
    async () => new Response("private upstream error", { status: 500 }),
  );
  const failure = await h.call(request());
  assert.equal(failure.statusCode, 503);
  assert.equal(failure.body.includes("private upstream"), false);
  assert.equal((await h.call(request())).statusCode, 429);
  assert.equal((await h.capabilities()).json().data.reason, "quota_reached");
  await h.call(request(), h.b);
  h.db.prepare("DELETE FROM pronunciation_usage WHERE user_id=?").run(h.a.id);
  assert.equal((await h.call(request())).statusCode, 429);
  assert.equal(
    h.db.prepare("SELECT seconds FROM pronunciation_totals").get().seconds,
    2,
  );
  h.advance(32 * 86400000);
  assert.equal(
    createPronunciationStore(h.app.context).capabilities(h.a.id).enabled,
    true,
  );
});
test("single persistent lease prevents overlapping upstream calls and failures release it", async (t) => {
  let release;
  const waiting = new Promise((resolve) => {
    release = resolve;
  });
  const h = await fixture(t, {}, async () => {
    await waiting;
    return new Response(JSON.stringify({ RecognitionStatus: "NoMatch" }));
  });
  const pending = h.call(request());
  while (h.calls() === 0)
    await new Promise((resolve) => setTimeout(resolve, 1));
  const blocked = await h.call(request(), h.b);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.json().error.code, "PRONUNCIATION_BUSY");
  release();
  assert.equal((await pending).json().data.status, "unrecognized");
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_lock").get().n,
    0,
  );
  assert.equal((await h.call(request(), h.b)).statusCode, 200);
});
test("90-day usage cleanup preserves current budgets and site records have bounded retention", async (t) => {
  const h = await fixture(t);
  await h.call(request());
  h.advance(100 * 86400000);
  const store = createPronunciationStore(h.app.context);
  store.capabilities(h.a.id);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_usage").get().n,
    0,
  );
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_totals").get().n,
    1,
  );
  h.advance(400 * 86400000);
  store.capabilities(h.a.id);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_totals").get().n,
    0,
  );
});
test("production rejects an injected upstream transport before creating application state", async () => {
  await assert.rejects(
    createApp({
      config: { production: true },
      pronunciationFetch: async () => {},
    }),
    /disabled in production/,
  );
});
test("actual admin soft deletion removes personal usage without refunding the site total", async (t) => {
  const h = await fixture(t);
  await h.call(request(), h.b);
  h.db.prepare("UPDATE users SET role='superadmin' WHERE id=?").run(h.a.id);
  h.db
    .prepare(
      "UPDATE sessions SET reauth_until='2026-11-11T00:10:00.000Z' WHERE user_id=?",
    )
    .run(h.a.id);
  const removed = await h.app.inject({
    method: "DELETE",
    url: `/api/admin/users/${h.b.id}`,
    headers: h.a.headers,
    payload: { reason: "isolated cleanup test" },
  });
  assert.equal(removed.statusCode, 200, removed.body);
  assert.equal(
    h.db
      .prepare("SELECT count(*) n FROM pronunciation_usage WHERE user_id=?")
      .get(h.b.id).n,
    0,
  );
  assert.equal(
    h.db.prepare("SELECT seconds FROM pronunciation_totals").get().seconds,
    1,
  );
});
test("route abort/close cancels provider work and releases lease without refunding reserved usage", async (t) => {
  const h = await fixture(t);
  for (const event of ["aborted", "close"]) {
    let handler, fetchSignal;
    initializePronunciation(
      {
        get() {},
        post(_path, _options, fn) {
          handler = fn;
        },
      },
      {
        ...h.app.context,
        auth: { requireUser: () => ({ id: h.a.id }) },
        pronunciationFetch: async (_url, options) => {
          fetchSignal = options.signal;
          return new Promise(() => {});
        },
      },
    );
    const raw = new EventEmitter(),
      output = new EventEmitter();
    const pending = handler({ body: request(), raw }, { raw: output });
    (event === "aborted" ? raw : output).emit(event);
    await assert.rejects(pending, { code: "PRONUNCIATION_CANCELED" });
    assert.equal(fetchSignal.aborted, true);
    assert.equal(
      h.db.prepare("SELECT count(*) n FROM pronunciation_lock").get().n,
      0,
    );
    assert.equal(raw.listenerCount("aborted"), 0);
    assert.equal(output.listenerCount("close"), 0);
  }
  assert.equal(
    h.db.prepare("SELECT seconds FROM pronunciation_totals").get().seconds,
    2,
  );
});

const localEnvironment = { LINGOQUEST_PRONUNCIATION_PROVIDER: "local" };
const localRequest = (overrides) =>
  request({ consentVersion: "local-pronunciation-v1", ...overrides });
const localResult = (body) => ({
  id: body.requestId,
  provider: "local",
  locale: "en-US",
  referenceText: body.referenceText,
  kind: body.kind,
  recognizedText: "Good morning.",
  status: "assessed",
  scores: {
    accuracy: null,
    fluency: null,
    completeness: null,
    pronunciation: null,
  },
  comparison: { status: "review", method: "phoneme-comparison-v1" },
  words: [
    {
      word: "Good",
      accuracy: null,
      errorType: "None",
      phonemes: [],
      comparison: {
        status: "matched",
        expected: ["ɡ", "ʊ", "d"],
        heard: ["ɡ", "ʊ", "d"],
      },
    },
    {
      word: "morning",
      accuracy: null,
      errorType: "Mispronunciation",
      phonemes: [],
      comparison: {
        status: "review",
        expected: ["m", "ɔː", "n", "ɪ", "ŋ"],
        heard: ["m", "ɔː", "n", "ɪ", "n"],
      },
    },
  ],
});

test("local route binds consent, identity and discrete evidence with no reference or audio persistence", async (t) => {
  const h = await fixture(t, localEnvironment, async (url, options) => {
    assert.equal(url, "http://127.0.0.1:8790/assess");
    const body = JSON.parse(options.body);
    assert.equal(body.consentVersion, "local-pronunciation-v1");
    return Response.json(localResult(body));
  });
  const caps = (await h.capabilities()).json().data;
  assert.equal(caps.enabled, true);
  assert.equal(caps.provider, "local");
  assert.equal(caps.consentVersion, "local-pronunciation-v1");
  assert.equal((await h.call(localRequest(), null)).statusCode, 401);
  assert.equal(
    (await h.call(localRequest(), h.a, { "x-csrf-token": "bad" })).statusCode,
    403,
  );
  assert.equal(
    (await h.call(localRequest(), h.a, { "x-account-id": h.b.id })).statusCode,
    409,
  );
  assert.equal(
    (await h.call(request())).json().error.code,
    "PRONUNCIATION_INVALID",
  );
  assert.equal(h.calls(), 0);
  const body = localRequest();
  const response = await h.call(body);
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json().data, localResult(body));
  assert.equal(response.headers["cache-control"], "no-store");
  assert.equal(
    (await h.call(body)).json().error.code,
    "PRONUNCIATION_ALREADY_SUBMITTED",
  );
  assert.equal(h.calls(), 1);
  const usage = JSON.stringify(
    h.db.prepare("SELECT * FROM pronunciation_usage").all(),
  );
  assert.equal(usage.includes(body.referenceText), false);
  assert.equal(usage.includes(body.audioBase64), false);
  assert.equal(usage.includes("phoneme-comparison"), false);
});

test("local invalid and silent input spend no quota; busy consumes reservation and never bypasses limits", async (t) => {
  const h = await fixture(
    t,
    { ...localEnvironment, LINGOQUEST_PRONUNCIATION_USER_DAILY_REQUESTS: "1" },
    async () => new Response("private worker error", { status: 429 }),
  );
  const silent = localRequest();
  const wav = Buffer.from(silent.audioBase64, "base64");
  wav.fill(0, 44);
  assert.equal(
    (await h.call({ ...silent, audioBase64: wav.toString("base64") })).json()
      .error.code,
    "PRONUNCIATION_SILENCE",
  );
  assert.equal(
    (await h.call(localRequest({ audioBase64: "invalid" }))).statusCode,
    400,
  );
  assert.equal(h.calls(), 0);
  const busy = await h.call(localRequest());
  assert.equal(busy.json().error.code, "PRONUNCIATION_BUSY");
  assert.equal(busy.body.includes("private worker"), false);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_lock").get().n,
    0,
  );
  const quota = await h.call(localRequest());
  assert.equal(quota.json().error.code, "PRONUNCIATION_QUOTA");
  assert.equal(quota.body.includes("免费"), false);
  assert.equal(h.calls(), 1);
});

test("local abort removes request listeners but worker must retain independent CPU concurrency lock", async (t) => {
  const h = await fixture(t, localEnvironment);
  let handler, fetchSignal;
  initializePronunciation(
    {
      get() {},
      post(_path, _options, fn) {
        handler = fn;
      },
    },
    {
      ...h.app.context,
      auth: { requireUser: () => ({ id: h.a.id }) },
      pronunciationFetch: async (_url, options) => {
        fetchSignal = options.signal;
        return new Promise(() => {});
      },
    },
  );
  const raw = new EventEmitter(),
    output = new EventEmitter();
  const pending = handler({ body: localRequest(), raw }, { raw: output });
  const lock = h.db.prepare("SELECT expires_at FROM pronunciation_lock").get();
  assert.equal(lock.expires_at, "2026-11-11T00:01:10.000Z");
  raw.emit("aborted");
  await assert.rejects(pending, { code: "PRONUNCIATION_CANCELED" });
  assert.equal(fetchSignal.aborted, true);
  assert.equal(raw.listenerCount("aborted"), 0);
  assert.equal(output.listenerCount("close"), 0);
  assert.equal(
    h.db.prepare("SELECT count(*) n FROM pronunciation_lock").get().n,
    0,
  );
});
