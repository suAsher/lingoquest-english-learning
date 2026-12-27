import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { setup } from "./auth-harness.mjs";
import { deviceLabel, initializeAuthTables } from "../session.mjs";
import { PERMISSIONS, ROLES, can, permissionsOf } from "../permissions.mjs";

const PASSWORD = "River2026!";
const sessionOf = (response) => ({
  ...response.json().data,
  cookie: response.headers["set-cookie"].split(";")[0],
});
async function join(h, username = "asher", extra = {}) {
  const response = await h.request("POST", "/api/auth/register", {
    username,
    password: PASSWORD,
    ...extra,
  });
  assert.equal(response.statusCode, 200, response.body);
  return sessionOf(response);
}

test("a username and a password are enough to register and sign in; names are case-insensitive", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await join(h, "Asher_01");
  assert.equal(s.user.username, "asher_01");
  assert.equal(s.user.email, null);
  assert.equal(s.user.name, "asher_01");
  assert.equal(s.user.role, "user");
  assert.equal(s.user.resetCodeSet, true);
  assert.deepEqual(s.permissions, []);
  assert.match(s.resetCode, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
  assert.equal(
    h.db
      .prepare("SELECT reset_code_hash h FROM users")
      .get()
      .h.includes(s.resetCode),
    false,
  );
  for (const body of [
    { account: "ASHER_01", password: PASSWORD },
    { email: "asher_01", password: PASSWORD },
  ])
    assert.equal(
      (await h.request("POST", "/api/auth/login", body)).statusCode,
      200,
    );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        account: "asher_01",
        password: "wrong-pass-1",
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        account: "nobody",
        password: PASSWORD,
      })
    ).statusCode,
    401,
  );
  for (const body of [
    { username: "asher_01", password: PASSWORD },
    { username: "ASHER_01", password: PASSWORD },
    { username: "admin", password: PASSWORD },
    { username: "ab", password: PASSWORD },
    { username: "newname", password: "12345678" },
    { username: "newname", password: "xxNewName99" },
    { password: PASSWORD },
  ])
    assert.equal(
      (await h.request("POST", "/api/auth/register", body)).statusCode,
      400,
      JSON.stringify(body),
    );
  assert.equal(h.db.prepare("SELECT count(*) n FROM users").get().n, 1);
  // Extra fields are ignored: nobody registers themselves into a staff role.
  const sneaky = await h.request("POST", "/api/auth/register", {
    username: "newname",
    password: PASSWORD,
    role: "superadmin",
  });
  assert.equal(sneaky.json().data.user.role, "user");
});

test("the recovery code resets a forgotten password once, signs other devices out and is replaced", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await join(h);
  const next = "Harbor2027?";
  for (const body of [
    { account: "asher", resetCode: "AAAAA-AAAAA-AAAAA-AAAAA", password: next },
    { account: "nobody", resetCode: s.resetCode, password: next },
    { account: "asher", resetCode: s.resetCode, password: "12345678" },
  ])
    assert.notEqual(
      (await h.request("POST", "/api/auth/recover", body)).statusCode,
      200,
    );
  const done = await h.request("POST", "/api/auth/recover", {
    account: " Asher ",
    resetCode: s.resetCode.toLowerCase().replace(/-/g, " "),
    password: next,
  });
  assert.equal(done.statusCode, 200, done.body);
  const fresh = sessionOf(done);
  assert.notEqual(fresh.resetCode, s.resetCode);
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    401,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, fresh)).statusCode,
    200,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/recover", {
        account: "asher",
        resetCode: s.resetCode,
        password: PASSWORD,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        account: "asher",
        password: PASSWORD,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        account: "asher",
        password: next,
      })
    ).statusCode,
    200,
  );

  assert.equal(
    (
      await h.request(
        "POST",
        "/api/me/reset-code",
        { password: "wrong-pass-1" },
        fresh,
      )
    ).statusCode,
    401,
  );
  const rotated = await h.request(
    "POST",
    "/api/me/reset-code",
    { password: next },
    fresh,
  );
  assert.equal(rotated.statusCode, 200, rotated.body);
  assert.equal(
    (
      await h.request("POST", "/api/auth/recover", {
        account: "asher",
        resetCode: fresh.resetCode,
        password: PASSWORD,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/recover", {
        account: "asher",
        resetCode: rotated.json().data.resetCode,
        password: PASSWORD,
      })
    ).statusCode,
    200,
  );
});

test("guessing recovery codes is rate limited per account", async (t) => {
  const h = await setup();
  t.after(h.close);
  await join(h);
  const attempt = () =>
    h.request("POST", "/api/auth/recover", {
      account: "asher",
      resetCode: "AAAAA-AAAAA-AAAAA-AAAAA",
      password: "Harbor2027?",
    });
  for (let i = 0; i < 10; i++) assert.equal((await attempt()).statusCode, 401);
  assert.equal((await attempt()).statusCode, 429);
});

test("older e-mail accounts keep working and can add a username; taken names are refused", async (t) => {
  const h = await setup();
  t.after(h.close);
  const old = await h.register("old@example.com");
  assert.equal(old.user.username, null);
  await join(h, "taken");
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/me/username",
        { username: "taken", password: PASSWORD },
        old,
      )
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/me/username",
        { username: "fresh1", password: "wrong-pass-1" },
        old,
      )
    ).statusCode,
    401,
  );
  const set = await h.request(
    "POST",
    "/api/me/username",
    { username: "Fresh1", password: PASSWORD },
    old,
  );
  assert.equal(set.statusCode, 200, set.body);
  assert.equal(set.json().data.user.username, "fresh1");
  for (const account of ["fresh1", "old@example.com"])
    assert.equal(
      (
        await h.request("POST", "/api/auth/login", {
          account,
          password: PASSWORD,
        })
      ).statusCode,
      200,
    );
  const renamed = await h.request(
    "POST",
    "/api/me/profile",
    { name: "小苏" },
    old,
  );
  assert.equal(renamed.json().data.user.name, "小苏");
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/me/profile",
        { name: "", role: "admin" },
        old,
      )
    ).statusCode,
    400,
  );
});

test("the device list shows only my sessions and lets me sign another device out", async (t) => {
  const h = await setup();
  t.after(h.close);
  const phone = await join(h);
  const other = await join(h, "someone");
  h.advance(1000);
  const login = await h.app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { account: "asher", password: PASSWORD },
    headers: {
      "user-agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    },
  });
  const laptop = sessionOf(login);
  const list = (
    await h.request("GET", "/api/me/sessions", undefined, laptop)
  ).json().data.items;
  assert.equal(list.length, 2);
  assert.deepEqual(
    list.map((item) => item.current),
    [true, false],
  );
  assert.equal(list[0].device, "iPhone · Safari");
  assert.equal(JSON.stringify(list).includes("token"), false);
  const theirs = (
    await h.request("GET", "/api/me/sessions", undefined, other)
  ).json().data.items[0].id;
  assert.equal(
    (await h.request("DELETE", `/api/me/sessions/${theirs}`, undefined, laptop))
      .statusCode,
    404,
  );
  assert.equal(
    (
      await h.request(
        "DELETE",
        `/api/me/sessions/${list[0].id}`,
        undefined,
        laptop,
      )
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await h.request(
        "DELETE",
        `/api/me/sessions/${list[1].id}`,
        undefined,
        laptop,
      )
    ).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, phone)).statusCode,
    401,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, laptop)).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, other)).statusCode,
    200,
  );
  assert.equal(
    deviceLabel(
      "Mozilla/5.0 (Linux; Android 14) Chrome/130 MicroMessenger/8.0",
    ),
    "安卓设备 · 微信",
  );
  assert.equal(deviceLabel(undefined), "未知设备");
});

test("learners stay signed in for 30 idle days", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await join(h);
  h.advance(29 * 86400000);
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    200,
  );
  h.advance(30 * 86400000 + 1);
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    401,
  );
});

test("the role table: learners nothing, support read and reset, admins manage, owner everything", async (t) => {
  assert.deepEqual(ROLES, ["user", "support", "admin", "superadmin"]);
  assert.deepEqual(permissionsOf("user"), []);
  assert.deepEqual(permissionsOf("superadmin"), Object.keys(PERMISSIONS));
  assert.deepEqual(permissionsOf("support").sort(), [
    "admin.access",
    "feedback.manage",
    "orders.read",
    "plans.read",
    "users.progress",
    "users.read",
    "users.reset",
  ]);
  for (const permission of [
    "users.delete",
    "roles.assign",
    "plans.manage",
    "settings.manage",
  ])
    assert.equal(can("admin", permission), false, permission);
  assert.equal(can("admin", "users.manage"), true);
  assert.equal(can("support", "unknown.permission"), false);

  const h = await setup();
  t.after(h.close);
  h.app.post("/guarded/:permission", (req) => ({
    id: h.ctx.auth.requireAdmin(req, { permission: req.params.permission }).id,
  }));
  const s = await join(h);
  const tryIt = async (permission) =>
    (await h.request("POST", `/guarded/${permission}`, {}, s)).statusCode;
  assert.equal(await tryIt("users.read"), 403);
  h.db.prepare("UPDATE users SET role='support' WHERE id=?").run(s.user.id);
  // Staff must have verified recently before any change.
  assert.equal(await tryIt("users.reset"), 403);
  h.db
    .prepare("UPDATE sessions SET reauth_until=?")
    .run(new Date(+h.ctx.now() + 600000).toISOString());
  assert.equal(await tryIt("users.reset"), 200);
  assert.equal(await tryIt("users.manage"), 403);
  assert.equal(await tryIt("users.delete"), 403);
  assert.equal((await h.request("POST", "/admin", {}, s)).statusCode, 403);
  const seen = (await h.request("GET", "/api/session", undefined, s)).json()
    .data;
  assert.equal(seen.user.role, "support");
  assert.ok(
    seen.permissions.includes("users.reset") &&
      !seen.permissions.includes("users.manage"),
  );
});

test("an e-mail-era database is rebuilt in place without losing accounts, sessions or references", () => {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin','superadmin')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','disabled','deleted')),
    password_hash TEXT, email_verified INTEGER NOT NULL DEFAULT 0, mfa_secret TEXT,
    mfa_counter INTEGER NOT NULL DEFAULT -1, mfa_pending TEXT, mfa_pending_expires TEXT,
    recovery_hashes TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT, reauth_until TEXT
  );
  CREATE TABLE cloud_progress (user_id TEXT PRIMARY KEY REFERENCES users(id), body TEXT);
  INSERT INTO users VALUES('o','Owner@Example.com','Owner','superadmin','active','hash-o',1,'mfa',7,NULL,NULL,'["r"]','2026-01-01','2026-02-02');
  INSERT INTO users VALUES('u','u@example.com','U','user','disabled',NULL,0,NULL,-1,NULL,NULL,'[]','2026-03-03','2026-04-04');
  INSERT INTO sessions VALUES('s1','t1','o','2026-05-05','2099-01-01','2026-05-06',NULL);
  INSERT INTO cloud_progress VALUES('u','{}');`);
  const before = db.prepare("SELECT * FROM users ORDER BY id").all();
  initializeAuthTables(db);
  initializeAuthTables(db);
  const after = db.prepare("SELECT * FROM users ORDER BY id").all();
  assert.deepEqual(
    after.map(({ username, reset_code_hash, avatar_updated_at, ...row }) => row),
    before,
  );
  assert.ok(
    after.every((row) => row.username === null && row.reset_code_hash === null),
  );
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
  assert.equal(
    db.prepare("SELECT device FROM sessions WHERE id='s1'").get().device,
    null,
  );
  assert.equal(
    db.prepare("SELECT name FROM sqlite_master WHERE name='users_next'").get(),
    undefined,
  );
  // The relaxed table accepts what the old one refused; references still bind to it.
  db.prepare(
    "INSERT INTO users(id,username,name,role,status,created_at,updated_at) VALUES('n','newbie','N','support','active','x','x')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO users(id,username,name,created_at,updated_at) VALUES('m','NEWBIE','M','x','x')",
      )
      .run(),
  );
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO users(id,name,created_at,updated_at) VALUES('z','Z','x','x')",
      )
      .run(),
  );
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO sessions VALUES('s2','t2','missing','x','x','x',NULL,NULL)",
      )
      .run(),
  );
  assert.throws(() => db.prepare("DELETE FROM users WHERE id='u'").run());
  db.close();
});

test("a learner sets, replaces and removes their own avatar; only real pictures are kept", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await join(h);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(200, 7),
  ]);
  for (const bad of [
    Buffer.alloc(300, 1),
    Buffer.concat([png, Buffer.alloc(160_000)]),
  ])
    assert.equal(
      (
        await h.request(
          "POST",
          "/api/me/avatar",
          { imageBase64: bad.toString("base64") },
          s,
        )
      ).statusCode,
      400,
    );
  const set = await h.request(
    "POST",
    "/api/me/avatar",
    { imageBase64: png.toString("base64") },
    s,
  );
  assert.equal(set.statusCode, 200, set.body);
  const url = set.json().data.user.avatarUrl;
  assert.match(url, new RegExp(`^/api/avatars/${s.user.id}\\?v=`));
  const image = await h.app.inject({ url });
  assert.equal(image.statusCode, 200);
  assert.equal(image.headers["content-type"], "image/png");
  assert.deepEqual(image.rawPayload, png);
  const removed = await h.request("DELETE", "/api/me/avatar", undefined, s);
  assert.equal(removed.json().data.user.avatarUrl, null);
  assert.equal((await h.app.inject({ url })).statusCode, 404);
});
