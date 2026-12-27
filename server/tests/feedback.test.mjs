import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";
import { clientLabel } from "../feedback.mjs";

const PHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.81(0x18005134) NetType/4G Language/zh_CN";

async function fixture(t) {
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
  const call = async (method, url, session, payload, headers = {}) => {
    const response = await app.inject({
      method,
      url,
      payload,
      headers: {
        "x-lingoquest-client": "miniprogram",
        "x-lingoquest-request": "1",
        "user-agent": PHONE,
        ...(session && {
          authorization: `Bearer ${session.sessionToken}`,
          "x-account-id": session.user.id,
        }),
        ...headers,
      },
    });
    return { status: response.statusCode, ...response.json() };
  };
  const register = async (username, role = "user") => {
    const { data } = await call("POST", "/api/auth/register", null, {
      username,
      password: "River2026!",
    });
    assert.ok(data?.sessionToken, username);
    db.prepare("UPDATE users SET role=? WHERE id=?").run(role, data.user.id);
    // Staff confirm their password before any change; here that has just happened.
    if (role !== "user")
      db.prepare("UPDATE sessions SET reauth_until=? WHERE user_id=?").run(
        new Date(Date.now() + 600_000).toISOString(),
        data.user.id,
      );
    return data;
  };
  const send = (session, extra = {}) =>
    call("POST", "/api/me/feedback", session, {
      requestId: randomUUID(),
      kind: "bug",
      text: "点提交没有反应",
      where: "词汇 · deadline",
      version: "0.38.0",
      ...extra,
    });
  return { app, db, call, register, send };
}

test("a learner sends feedback, staff answer it, and only the sender sees the answer", async (t) => {
  const { call, register, send, db } = await fixture(t);
  const learner = await register("learner1");
  const other = await register("learner2");
  const staff = await register("helper1", "support");
  const sent = await send(learner);
  assert.equal(sent.status, 200, JSON.stringify(sent));
  assert.equal(sent.data.status, "new");
  assert.equal(sent.data.where, "词汇 · deadline");

  const queue = await call("GET", "/api/admin/feedback", staff);
  assert.equal(queue.data.waiting, 1);
  assert.equal(
    queue.data.items[0].client,
    "微信小程序 · iOS 27.0 · 微信 8.0.81",
  );
  assert.equal(queue.data.items[0].version, "0.38.0");
  assert.equal(queue.data.items[0].user.account, "learner1");

  const path = `/api/admin/feedback/${sent.data.id}`;
  const answered = await call("PATCH", path, staff, {
    status: "done",
    reply: "已修复，更新后再试",
  });
  assert.equal(answered.status, 200, JSON.stringify(answered));
  const mine = await call("GET", "/api/me/feedback", learner);
  assert.equal(mine.data.unread, 1);
  assert.equal(mine.data.items[0].reply, "已修复，更新后再试");
  // The learner's copy does not carry anything about staff or the device record.
  assert.deepEqual(Object.keys(mine.data.items[0]).sort(), [
    "createdAt",
    "id",
    "kind",
    "reply",
    "status",
    "text",
    "unread",
    "updatedAt",
    "where",
  ]);
  await call("POST", "/api/me/feedback/seen", learner, {});
  assert.equal((await call("GET", "/api/me/feedback", learner)).data.unread, 0);
  // Saving the same answer again is not news.
  await call("PATCH", path, staff, {
    status: "done",
    reply: "已修复，更新后再试",
  });
  assert.equal((await call("GET", "/api/me/feedback", learner)).data.unread, 0);

  assert.deepEqual(
    (await call("GET", "/api/me/feedback", other)).data.items,
    [],
  );
  assert.equal(
    (await call("DELETE", `/api/me/feedback/${sent.data.id}`, other, {}))
      .status,
    404,
  );
  assert.equal(
    (await call("DELETE", `/api/me/feedback/${sent.data.id}`, learner, {}))
      .status,
    200,
  );
  assert.equal(
    (await call("PATCH", path, staff, { status: "new" })).status,
    404,
  );
  const log = db
    .prepare("SELECT details FROM audit_events WHERE action='feedback.update'")
    .all();
  assert.equal(log.length, 1);
  assert.doesNotMatch(log[0].details, /已修复|没有反应/);
});

test("feedback needs an account, a known kind and some words, and a retry is filed once", async (t) => {
  const { call, register, send, db } = await fixture(t);
  assert.equal((await send(null)).status, 401);
  const learner = await register("learner1");
  assert.equal((await call("GET", "/api/admin/feedback", learner)).status, 403);
  for (const wrong of [
    { kind: "praise" },
    { text: "   " },
    { text: "长".repeat(501) },
    { where: "长".repeat(121) },
    { requestId: "1" },
    { extra: true },
  ])
    assert.equal(
      (await send(learner, wrong)).status,
      400,
      JSON.stringify(wrong),
    );
  const requestId = randomUUID();
  const first = await send(learner, { requestId });
  const again = await send(learner, { requestId });
  assert.equal(first.data.id, again.data.id);
  assert.equal(db.prepare("SELECT count(*) n FROM feedback").get().n, 1);
  for (let i = 1; i < 20; i++)
    assert.equal((await send(learner)).status, 200, String(i));
  assert.equal((await send(learner)).status, 429);
  assert.equal(
    (
      await call(
        "POST",
        "/api/me/feedback/seen",
        learner,
        {},
        { "x-account-id": "someone-else" },
      )
    ).status >= 400,
    true,
  );
});

test("staff can filter the queue, and new items come first", async (t) => {
  const { call, register, send } = await fixture(t);
  const learner = await register("learner1");
  const staff = await register("helper1", "admin");
  const a = await send(learner, { text: "第一条" });
  const b = await send(learner, { text: "第二条", kind: "idea" });
  await call("PATCH", `/api/admin/feedback/${b.data.id}`, staff, {
    status: "later",
  });
  const list = async (query = "") =>
    (await call("GET", `/api/admin/feedback${query}`, staff)).data;
  assert.deepEqual(
    (await list()).items.map((item) => item.id),
    [a.data.id, b.data.id],
  );
  assert.deepEqual(
    (await list("?status=later")).items.map((item) => item.id),
    [b.data.id],
  );
  assert.equal((await list("?status=later")).total, 1);
  assert.equal(
    (await call("GET", "/api/admin/feedback?status=x", staff)).status,
    400,
  );
});

test("the client label names the system without anything that identifies a person", () => {
  assert.equal(
    clientLabel(PHONE, "web"),
    "iPhone · 微信 · iOS 27.0 · 微信 8.0.81",
  );
  assert.equal(
    clientLabel(
      "Mozilla/5.0 (Linux; Android 14; V2309A) Chrome/120 Mobile",
      "web",
    ),
    "安卓设备 · Chrome · Android 14",
  );
  assert.equal(clientLabel(undefined, "web"), "未知设备");
});
