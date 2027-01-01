import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";
import {
  addDays,
  createInitialProgress,
} from "../runtime/progress-validator.mjs";

test("the owner sees who practised, counted from uploaded records", async (t) => {
  const app = await createApp({
    config: {
      ...readConfig({ LINGOQUEST_DATABASE: ":memory:" }),
      testPasswordHasher: {
        hash: async (value) => `test:${value}`,
        verify: async (value, hash) => hash === `test:${value}`,
      },
    },
  });
  t.after(() => app.close());
  const { db } = app.context;
  const call = async (method, url, session, payload) => {
    const response = await app.inject({
      method,
      url,
      payload,
      headers: {
        "x-lingoquest-client": "miniprogram",
        "x-lingoquest-request": "1",
        ...(session && {
          authorization: `Bearer ${session.sessionToken}`,
          "x-account-id": session.user.id,
        }),
      },
    });
    return { status: response.statusCode, ...response.json() };
  };
  const register = async (username) =>
    (
      await call("POST", "/api/auth/register", null, {
        username,
        password: "River2026!",
      })
    ).data;
  const today = new Date(app.context.now().getTime() + 8 * 3_600_000)
    .toISOString()
    .slice(0, 10);
  const learn = async (session, days) => {
    const progress = {
      ...createInitialProgress(),
      starter: { entries: {}, days },
    };
    const saved = await call("PUT", "/api/me/progress", session, {
      expectedRevision: 0,
      requireExact: true,
      progress: JSON.parse(JSON.stringify(progress)),
    });
    assert.equal(saved.status, 200);
  };
  const owner = await register("site_owner");
  db.prepare("UPDATE users SET role='superadmin' WHERE id=?").run(
    owner.user.id,
  );
  const active = await register("learner_a");
  const away = await register("learner_b");
  const opened = await register("learner_c");
  await register("learner_d");
  await learn(active, [addDays(today, -2), today]);
  await learn(away, [addDays(today, -10)]);
  await learn(opened, []);

  const { activity } = (await call("GET", "/api/admin/overview", owner)).data;
  assert.deepEqual(
    [activity.today, activity.week, activity.month, activity.learners],
    [1, 1, 2, 2],
  );
  assert.equal(activity.days.length, 14);
  assert.deepEqual(activity.days.at(-1), { day: today, count: 1, joined: 4 });
  assert.equal(activity.days.at(-11).count, 1);

  const { items } = (await call("GET", "/api/admin/users", owner)).data;
  const of = (session) =>
    items.find(({ id }) => id === session.user.id).learning;
  assert.deepEqual(
    [of(active).days, of(active).week, of(active).last],
    [2, 2, today],
  );
  assert.equal(of(opened).last, null);
  assert.equal(
    items.find(({ username }) => username === "learner_d").learning,
    null,
  );
  const list = async (query) =>
    (await call("GET", `/api/admin/users?${query}`, owner)).data.items.map(
      ({ username }) => username,
    );
  assert.deepEqual(await list("show=week"), ["learner_a"]);
  assert.deepEqual(await list("show=away"), ["learner_b"]);
  assert.deepEqual(await list("show=never"), [
    "learner_d",
    "learner_c",
    "site_owner",
  ]);
  assert.deepEqual((await list("sort=practised")).slice(0, 2), [
    "learner_a",
    "learner_b",
  ]);
  assert.deepEqual(await list("limit=2&page=2&sort=joined"), [
    "learner_b",
    "learner_a",
  ]);
  assert.deepEqual(await list("q=learner_a"), ["learner_a"]);
  assert.equal(
    (await call("GET", "/api/admin/users?show=x", owner)).status,
    400,
  );
  const overview = (await call("GET", "/api/admin/overview", owner)).data;
  assert.equal(activity.joined, 4);
  assert.match(overview.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual(overview.backups, { local: null, offsite: null });
  assert.equal(overview.ai.used, 0);
  const board = (await call("GET", "/api/admin/dashboard", owner)).data;
  assert.equal(board.users, 4);
  assert.deepEqual(board.practised, { today: 1, week: 1, before: 1 });
  assert.deepEqual(board.funnel, {
    joined: 4,
    practised: 2,
    returned: 1,
    week: 1,
  });
  assert.equal(board.totals.days, 3);
  assert.equal(board.days.length, 30);
  assert.deepEqual(board.days.at(-1), { day: today, count: 1, joined: 4 });
  assert.deepEqual(
    board.people.map(({ account, recent }) => [account, recent.length]),
    [
      ["learner_a", 2],
      ["learner_b", 1],
    ],
  );
  assert.ok(board.feed.length > 0);
  assert.ok(board.feed.every(({ account }) => account !== "site_owner"));
  assert.equal((await call("GET", "/api/admin/dashboard", active)).status, 403);
  // The log names people, and can be narrowed to the owner's own work.
  const log = async (query) =>
    (await call("GET", `/api/admin/audit?${query}`, owner)).data.items;
  assert.deepEqual(await log("group=manage"), []);
  const [first] = await log("group=account");
  assert.equal(first.action, "auth.register");
  assert.equal(first.actor.username, "learner_d");
  assert.deepEqual(Object.keys(first.actor).sort(), [
    "email",
    "id",
    "name",
    "username",
  ]);
  // One record that cannot be read leaves the page usable.
  db.prepare(
    "UPDATE cloud_progress SET progress_json='{}' WHERE user_id=?",
  ).run(away.user.id);
  const after = (await call("GET", "/api/admin/overview", owner)).data.activity;
  assert.equal(after.learners, 1);
  // Learners cannot look at it.
  assert.notEqual(
    (await call("GET", "/api/admin/overview", active)).status,
    200,
  );
  // Accounts WeChat's own review signed in to carry a mark and can be left out.
  const everyone = (await call("GET", "/api/admin/users?show=all", owner)).data;
  assert.ok(everyone.items.every((item) => item.reviewer === false));
  const robot = everyone.items.find((item) => item.role === "user");
  app.context.audit(robot.id, "auth.wechat_login", robot.id, {
    client: "wechat-review",
  });
  const people = (await call("GET", "/api/admin/users?show=people", owner))
    .data;
  assert.equal(people.total, everyone.total - 1);
  assert.ok(people.items.every((item) => item.id !== robot.id));
  assert.equal(
    (await call("GET", "/api/admin/users?show=all", owner)).data.items.find(
      (item) => item.id === robot.id,
    ).reviewer,
    true,
  );
});
