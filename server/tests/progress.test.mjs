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
