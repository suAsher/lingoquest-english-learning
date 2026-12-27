import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import Database from "better-sqlite3";
import { initializeProgress } from "../progress.mjs";
import { createInitialProgress } from "../runtime/progress-validator.mjs";
import { HttpError, errorResponse } from "../errors.mjs";
function fixture(t) {
  const app = Fastify({ bodyLimit: 8_100_000 });
  const db = new Database(":memory:");
  let date = new Date("2026-11-06T00:00:00Z");
  let tier = "plus";
  const audited = [];
  const ctx = {
    db,
    now: () => date,
    auth: {
      requireUser(req) {
        if (!req.headers["x-test-user"])
          throw new HttpError(401, "AUTH", "required");
        return {
          id: req.headers["x-test-user"],
          role: req.headers["x-role"] ?? "user",
        };
      },
      requireAdmin(req) {
        const u = this.requireUser(req);
        if (u.role !== "admin") throw new HttpError(403, "FORBIDDEN", "no");
        return u;
      },
    },
    memberships: {
      get: () => ({
        planId: tier,
        snapshotLimit: tier === "free" ? 1 : tier === "plus" ? 30 : 90,
        reportExport: tier === "pro",
      }),
    },
    audit: (...args) => audited.push(args),
  };
  app.setErrorHandler((error, _request, reply) => errorResponse(error, reply));
  initializeProgress(app, ctx);
  t.after(async () => {
    await app.close();
    db.close();
  });
  const call = (method, url, body, user = "a", extra = {}) =>
    app.inject({
      method,
      url,
      headers: { "x-test-user": user, "x-account-id": user, ...extra },
      payload: body,
    });
  return {
    app,
    db,
    call,
    audited,
    tier: (v) => (tier = v),
    advance: (h) => (date = new Date(date.getTime() + h * 3600e3)),
  };
}
const initial = (name = "Learner") => ({ ...createInitialProgress(), name });
const read = (res) => res.json().data;
test("opt-in exact writes reject unsupported fields before any mutation", async (t) => {
  const { call } = fixture(t);
  const url = "/api/me/progress";
  assert.equal(read(await call("GET", url)).syncVersion, undefined);
  assert.equal(read(await call("GET", url + "?sync=1")).syncVersion, 1);
  const response = await call("PUT", url, {
    expectedRevision: 0,
    requireExact: true,
    progress: { ...initial(), futureLesson: { done: true } },
  });
  assert.equal(response.statusCode, 409);
  assert.equal(response.json().error.code, "PROGRESS_UNSUPPORTED");
  assert.equal(read(await call("GET", url)).revision, 0);
});
test("legacy writes can update old records but cannot strip newer fields at the same revision", async (t) => {
  const { call, db, advance } = fixture(t);
  const url = "/api/me/progress";
  const day = "2026-12-12";
  const at = day + "T00:00:00Z";
  const vocab = {
    list: "ngsl-1.2",
    startRank: 1,
    cards: {},
    log: {},
    book: [],
    placements: [],
  };
  const extensions = [
    { starter: { entries: { work: { choice: 0 } }, days: [] } },
    {
      vocab: { ...vocab, cards: { 1: { s: 6, d: day, l: 0, pending: true } } },
    },
    { vocab: { ...vocab, log: { [day]: { n: 0, r: 0, c: 0, k: 1 } } } },
    { vocab: { ...vocab, book: [1], bookDue: { 1: day } } },
    {
      listen: {
        episodes: {
          "work-1": {
            openedAt: at,
            lastAt: at,
            step: "blind",
            blind: null,
            reveals: 0,
            lookups: 0,
            dictation: null,
            pattern: null,
            speak: null,
            done: null,
            reviews: [{ kind: "blind", index: 0, label: "Replay", due: day }],
          },
        },
      },
    },
    {
      reader: {
        passages: {
          "new-coworker": {
            openedAt: at,
            lastAt: at,
            step: "summary",
            translations: 0,
            lookups: 0,
            questions: { answered: 2, correct: 1 },
            checks: [],
            selfSmooth: null,
            pendingAloud: true,
            quietDays: [day],
          },
        },
      },
    },
  ];
  const write = (expectedRevision, progress, options) =>
    call("PUT", url, { expectedRevision, progress, ...options });
  assert.equal((await write(0, initial())).statusCode, 200);
  assert.equal((await write(1, initial("Legacy"))).statusCode, 200);
  const [first] = read(await call("GET", "/api/me/snapshots")).items;
  let revision = 2;
  for (const extension of extensions) {
    const progress = { ...initial(), ...extension };
    const updated = await write(revision, progress, { requireExact: true });
    assert.equal(updated.statusCode, 200, updated.body);
    revision++;
    const stale = await write(revision - 1, initial());
    assert.equal(stale.json().error.code, "PROGRESS_CONFLICT");
    advance(7);
    const before = read(await call("GET", "/api/me/snapshots"));
    const blocked = await write(revision, initial("Old client"), {
      requestId: "7a9e7bc8-0e07-4eb8-9403-26a976813d73",
    });
    assert.equal(blocked.statusCode, 422);
    assert.equal(blocked.json().error.code, "PROGRESS_CLIENT_OUTDATED");
    assert.match(blocked.json().error.message, /刷新网页或更新小程序/);
    assert.deepEqual(read(await call("GET", url)), read(updated));
    assert.deepEqual(read(await call("GET", "/api/me/snapshots")), before);
  }
  assert.equal(
    db.prepare("SELECT count(*) n FROM progress_receipts").get().n,
    0,
  );
  const restored = await call("POST", `/api/me/snapshots/${first.id}/restore`, {
    expectedRevision: revision,
  });
  assert.deepEqual(read(restored).progress, initial());
});
test("an older app keeps first tries and extra saved meanings it does not know", async (t) => {
  const { call } = fixture(t);
  const url = "/api/me/progress";
  const knows = [
    "evidence",
    "bookMore",
    "challenge",
    "route",
    "focus",
    "month",
  ];
  const put = (expectedRevision, progress, more) =>
    call("PUT", url, {
      expectedRevision,
      progress,
      requireExact: true,
      ...more,
    });
  const evidence = {
    items: {
      "work-1": {
        b0: { first: { at: "2026-12-26T10:00:00.000Z", ok: false }, tries: 1 },
      },
    },
  };
  const challenge = {
    items: {
      "invite-a": {
        first: {
          at: "2026-12-26T10:00:00.000Z",
          verdict: "conflict",
          miss: ["day"],
          rules: 1,
        },
        tries: 1,
      },
    },
  };
  const route = {
    at: "scope",
    items: {
      "first-day": {
        first: { at: "2026-12-26T10:00:00.000Z", rules: 1 },
        tries: 1,
      },
    },
  };
  const focus = {
    mistakes: [
      { at: "2026-12-26T10:00:00.000Z", key: "work-1:p1", cause: "time" },
    ],
  };
  const month = { items: { 1: { day: "2026-12-26", listen: "work-2" } } };
  const vocab = {
    list: "ngsl-1.2",
    startRank: 1,
    cards: {},
    log: {},
    book: [7, 24],
    bookAs: { 24: { term: "hold up", zh: "拖延" } },
    bookMore: { 24: [null] },
    placements: [],
  };
  assert.equal(
    (
      await put(
        0,
        { ...initial(), evidence, challenge, route, focus, month, vocab },
        { knows },
      )
    ).statusCode,
    200,
  );

  // What 0.30 sends back after practising: the same record without the newer parts.
  const { bookMore, ...older } = vocab;
  const synced = read(
    await put(1, { ...initial("Old app"), vocab: { ...older, startRank: 9 } }),
  );
  assert.deepEqual(synced.progress.evidence, evidence);
  assert.deepEqual(synced.progress.challenge, challenge);
  assert.deepEqual(synced.progress.vocab.bookMore, bookMore);
  assert.equal(synced.progress.vocab.startRank, 9, "its own changes are saved");

  // A word removed there takes its other meanings along.
  const { bookAs, ...plain } = older;
  const removed = read(
    await put(2, { ...initial(), vocab: { ...plain, book: [7] } }),
  );
  assert.equal(removed.progress.vocab.bookMore, undefined);
  assert.deepEqual(removed.progress.evidence, evidence);
  assert.ok(bookAs);

  // 0.33 reads first tries but not the newer tasks.
  const partly = read(
    await put(
      3,
      { ...initial(), evidence },
      { knows: ["evidence", "bookMore"] },
    ),
  );
  assert.deepEqual(partly.progress.challenge, challenge);
  assert.deepEqual(partly.progress.route, route);
  assert.deepEqual(partly.progress.focus, focus);
  assert.deepEqual(partly.progress.month, month);

  // An app that knows the fields can really clear them, as when starting over.
  const cleared = read(await put(4, initial(), { knows }));
  assert.equal(cleared.progress.evidence, undefined);
  assert.equal(cleared.progress.challenge, undefined);
  assert.equal(cleared.progress.route, undefined);
  assert.equal(cleared.progress.focus, undefined);
  assert.equal(cleared.progress.month, undefined);
});
test("a retried upload keeps later web edits and its receipt belongs to one account", async (t) => {
  const { call, db, advance } = fixture(t);
  const url = "/api/me/progress";
  const requestId = "7a9e7bc8-0e07-4eb8-9403-26a976813d73";
  const check = url + "?requestId=" + requestId;
  const payload = { requestId, expectedRevision: 0, progress: initial() };
  const results = await Promise.all([
    call("PUT", url, payload),
    call("PUT", url, payload),
  ]);
  assert.deepEqual(
    results.map((res) => read(res).revision),
    [1, 1],
  );
  assert.equal(read(await call("GET", check)).requestRevision, 1);
  assert.equal(
    read(await call("GET", check, undefined, "b")).requestRevision,
    null,
  );
  assert.equal(read(await call("PUT", url, payload, "b")).revision, 1);
  assert.equal(
    (await call("GET", check, undefined, "a", { "x-account-id": "b" }))
      .statusCode,
    409,
  );
  await call("PUT", url, { expectedRevision: 1, progress: initial("Web") });
  advance(7);
  const replay = read(await call("PUT", url, payload));
  assert.equal(replay.revision, 2);
  assert.equal(replay.progress.name, "Web");
  assert.equal(read(await call("GET", check)).requestRevision, 1);
  assert.equal(read(await call("GET", url)).requestRevision, undefined);
  assert.equal(read(await call("GET", "/api/me/snapshots")).items.length, 1);
  const wrong = await call("PUT", url, {
    ...payload,
    progress: initial("Other"),
  });
  assert.equal(wrong.statusCode, 409);
  assert.equal(wrong.json().error.code, "REQUEST_ID_CONFLICT");
  assert.equal(
    (await call("PUT", url, { ...payload, requestId: 7 })).statusCode,
    400,
  );
  assert.equal((await call("GET", url + "?requestId=invalid")).statusCode, 400);
  const count = db.prepare(
    "SELECT count(*) AS n FROM progress_receipts WHERE user_id=?",
  );
  for (let i = 0; i < 33; i++) {
    const result = await call("PUT", url, {
      ...payload,
      expectedRevision: i + 2,
      requestId: requestId.slice(0, -2) + String(i).padStart(2, "0"),
    });
    assert.equal(result.statusCode, 200);
  }
  assert.equal(count.get("a").n, 32);
  assert.equal(read(await call("GET", check)).requestRevision, null);
  db.prepare("DELETE FROM cloud_progress WHERE user_id=?").run("a");
  assert.equal(count.get("a").n, 0);
  assert.equal(count.get("b").n, 1);
});
test("latest is isolated, normalized, bounded, CAS protected and identity-bound", async (t) => {
  const { call } = fixture(t);
  assert.equal(read(await call("GET", "/api/me/progress")).revision, 0);
  assert.equal(
    (
      await call("PUT", "/api/me/progress", {
        expectedRevision: 0,
        progress: initial(),
      })
    ).statusCode,
    200,
  );
  assert.equal(read(await call("GET", "/api/me/progress")).revision, 1);
  assert.equal(
    read(await call("GET", "/api/me/progress", undefined, "b")).progress,
    null,
  );
  assert.equal(
    (
      await call("PUT", "/api/me/progress", {
        expectedRevision: 0,
        progress: initial("Lost"),
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await call("GET", "/api/me/progress", undefined, "a", {
        "x-account-id": "b",
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await call("PUT", "/api/me/progress", {
        expectedRevision: -1,
        progress: initial(),
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await call("PUT", "/api/me/progress", {
        expectedRevision: 1,
        progress: { ...initial(), xp: -2 },
      })
    ).statusCode,
    400,
  );
  assert.equal(
    (
      await call("PUT", "/api/me/progress", {
        expectedRevision: 1,
        progress: {
          ...initial(),
          role: "superadmin",
          membership: { planId: "pro" },
        },
      })
    ).statusCode,
    200,
  );
  assert.equal(
    read(await call("GET", "/api/me/progress")).progress.role,
    undefined,
  );
});
test("snapshots follow intervals and current membership, restore requires CAS", async (t) => {
  const { call, tier, advance, db } = fixture(t);
  await call("PUT", "/api/me/progress", {
    expectedRevision: 0,
    progress: initial("First"),
  });
  await call("PUT", "/api/me/progress", {
    expectedRevision: 1,
    progress: initial("Second"),
  });
  assert.equal(read(await call("GET", "/api/me/snapshots")).items.length, 1);
  advance(6);
  await call("PUT", "/api/me/progress", {
    expectedRevision: 2,
    progress: initial("Third"),
  });
  let items = read(await call("GET", "/api/me/snapshots")).items;
  assert.equal(items.length, 2);
  const first = items.at(-1).id;
  assert.equal(
    (
      await call("POST", `/api/me/snapshots/${first}/restore`, {
        expectedRevision: 1,
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await call(
        "POST",
        `/api/me/snapshots/${first}/restore`,
        { expectedRevision: 3 },
        "b",
      )
    ).statusCode,
    404,
  );
  tier("free");
  assert.equal(read(await call("GET", "/api/me/snapshots")).items.length, 1);
  assert.equal(
    db.prepare("SELECT count(*) n FROM progress_snapshots").get().n,
    2,
  );
  assert.equal(
    (
      await call("POST", `/api/me/snapshots/${first}/restore`, {
        expectedRevision: 3,
      })
    ).statusCode,
    403,
  );
  tier("plus");
  assert.equal(
    read(
      await call("POST", `/api/me/snapshots/${first}/restore`, {
        expectedRevision: 3,
      }),
    ).progress.name,
    "First",
  );
  assert.equal(read(await call("GET", "/api/me/progress")).revision, 4);
});
test("explicit backup enforces count/space and missing data errors", async (t) => {
  const { call, tier, db } = fixture(t);
  assert.equal((await call("POST", "/api/me/snapshots")).statusCode, 404);
  await call("PUT", "/api/me/progress", {
    expectedRevision: 0,
    progress: initial(),
  });
  tier("free");
  await call("POST", "/api/me/snapshots");
  assert.equal(
    db.prepare("SELECT count(*) n FROM progress_snapshots").get().n,
    1,
  );
  tier("plus");
  db.prepare("UPDATE progress_snapshots SET bytes=?").run(20 * 1024 * 1024);
  await call("POST", "/api/me/snapshots");
  assert.equal(
    db.prepare("SELECT sum(bytes) n FROM progress_snapshots").get().n <
      20 * 1024 * 1024,
    true,
  );
  assert.equal(
    (
      await call("POST", "/api/me/snapshots/missing/restore", {
        expectedRevision: 1,
      })
    ).statusCode,
    404,
  );
});
test("report is honest and entitlement protected; admin read checks role and audits", async (t) => {
  const { call, tier, audited } = fixture(t);
  await call("PUT", "/api/me/progress", {
    expectedRevision: 0,
    progress: initial(),
  });
  assert.equal((await call("GET", "/api/me/report")).statusCode, 403);
  tier("pro");
  const report = read(await call("GET", "/api/me/report"));
  assert.equal(report.completedLessonCount, 0);
  assert.equal(report.xp, 0);
  assert.equal(report.activeDays, 0);
  assert.equal(
    (await call("GET", "/api/admin/users/a/progress")).statusCode,
    403,
  );
  const admin = await call(
    "GET",
    "/api/admin/users/a/progress",
    undefined,
    "owner",
    { "x-role": "admin" },
  );
  assert.equal(read(admin).revision, 1);
  assert.equal(audited.at(-1)[1], "progress.read");
});

test("an app from before the school series keeps its episodes, checks, texts and first tries", async (t) => {
  const { call } = fixture(t);
  const url = "/api/me/progress";
  const at = "2026-12-28T10:00:00.000Z";
  const old = ["evidence", "bookMore", "challenge", "route", "focus", "month"];
  const put = (expectedRevision, progress, knows) =>
    call("PUT", url, { expectedRevision, progress, requireExact: true, knows });
  const episode = {
    openedAt: at,
    lastAt: at,
    step: "study",
    blind: { plays: 1, answered: 2, correct: 2 },
    reveals: 0,
    lookups: 0,
    dictation: null,
    pattern: null,
    speak: null,
    done: "2026-12-28",
  };
  const mine = {
    listen: {
      episodes: { "work-1": episode, "school-1": episode },
      checks: { "school-c5": [{ at, plays: 2, correct: 3, total: 4 }] },
    },
    evidence: {
      items: { "school-1": { b0: { first: { at, ok: true }, tries: 1 } } },
    },
  };
  const saved = await put(0, { ...initial(), ...mine }, [...old, "school"]);
  assert.equal(saved.statusCode, 200, saved.body);
  // The older app reads the record without the parts it does not know and sends the rest.
  const less = {
    ...initial("Old app"),
    listen: { episodes: { "work-1": episode } },
  };
  const after = await put(1, less, old);
  assert.equal(after.statusCode, 200, after.body);
  const kept = read(after).progress;
  assert.equal(kept.name, "Old app");
  assert.deepEqual(kept.listen, mine.listen);
  assert.deepEqual(kept.evidence, mine.evidence);
  // An app that knows the series may remove them.
  const removed = await put(2, less, [...old, "school"]);
  assert.deepEqual(read(removed).progress.listen, less.listen);
});
