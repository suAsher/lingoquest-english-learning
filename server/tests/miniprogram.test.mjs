import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";

const PASSWORD = "River2026!";
const APPID = "wx0123456789abcdef";
const SECRET = "0123456789abcdef0123456789abcdef";
const mini = {
  "x-lingoquest-client": "miniprogram",
  "x-lingoquest-request": "1",
};
const web = { origin: "http://localhost:4173", "x-lingoquest-request": "1" };

async function fixture(t, env = {}, openids = {}) {
  const calls = [];
  const app = await createApp({
    config: {
      ...readConfig({
        LINGOQUEST_DATABASE: ":memory:",
        LINGOQUEST_EXTRA_ORIGINS: "http://localhost:5173",
        ...env,
      }),
      testPasswordHasher: {
        hash: async (value) => `test:${value}`,
        verify: async (value, hash) => hash === `test:${value}`,
      },
    },
    wechatFetch: async (url) => {
      const parsed = new URL(url);
      calls.push(parsed);
      const openid = openids[parsed.searchParams.get("js_code")];
      return new Response(
        JSON.stringify(
          openid ? { openid, session_key: "k" } : { errcode: 40029 },
        ),
      );
    },
  });
  t.after(() => app.close());
  const call = (method, url, payload, headers = mini, session) =>
    app.inject({
      method,
      url,
      payload,
      headers: {
        ...headers,
        ...(session
          ? {
              authorization: `Bearer ${session.sessionToken}`,
              "x-account-id": session.user.id,
            }
          : {}),
      },
    });
  return { app, call, calls };
}

test("the mini program signs in with a bearer token and never touches browser cookies", async (t) => {
  const { call } = await fixture(t);
  const registered = await call("POST", "/api/auth/register", {
    username: "asher",
    password: PASSWORD,
  });
  assert.equal(registered.statusCode, 200, registered.body);
  assert.equal(registered.headers["set-cookie"], undefined);
  const session = registered.json().data;
  assert.match(session.sessionToken, /^[\w-]{40,}$/);
  const me = await call("GET", "/api/session", undefined, mini, session);
  assert.equal(me.json().data.user.username, "asher");
  // Writes need no CSRF token with a bearer token, but still need the account header.
  const write = await call(
    "POST",
    "/api/me/profile",
    { name: "小苏" },
    mini,
    session,
  );
  assert.equal(write.statusCode, 200, write.body);
  const devices = (
    await call("GET", "/api/me/sessions", undefined, mini, session)
  ).json().data.items;
  assert.equal(devices[0].device, "微信小程序");
  // A web request carrying the token as a cookie-less header is not a session.
  const asWeb = await call("GET", "/api/session", undefined, {}, session);
  assert.equal(asWeb.json().data.user, null);
  // A mini program request is never authenticated by a cookie.
  const login = await call(
    "POST",
    "/api/auth/login",
    { account: "asher", password: PASSWORD },
    web,
  );
  const cookie = login.headers["set-cookie"].split(";")[0];
  const sneaky = await call("GET", "/api/session", undefined, {
    ...mini,
    cookie,
  });
  assert.equal(sneaky.json().data.user, null);
  assert.equal(
    (await call("POST", "/api/auth/logout", {}, mini, session)).statusCode,
    200,
  );
  assert.equal(
    (await call("GET", "/api/session", undefined, mini, session)).json().data
      .user,
    null,
  );
});

test("the web accepts every configured origin and nothing else", async (t) => {
  const { call } = await fixture(t);
  for (const [origin, status] of [
    ["http://localhost:4173", 200],
    ["http://localhost:5173", 200],
    ["https://evil.test", 403],
  ])
    assert.equal(
      (
        await call(
          "POST",
          "/api/auth/register",
          {
            username: `u${origin.replace(/\W/g, "")}`.slice(0, 20),
            password: PASSWORD,
          },
          { origin, "x-lingoquest-request": "1" },
        )
      ).statusCode,
      status,
      origin,
    );
  assert.throws(() =>
    readConfig({
      LINGOQUEST_DATABASE: ":memory:",
      LINGOQUEST_EXTRA_ORIGINS: "http://a.test/path",
    }),
  );
});

test("WeChat sign-in stays closed until the AppID and secret are configured", async (t) => {
  const { call, app } = await fixture(t);
  assert.equal(
    (await call("POST", "/api/auth/wechat/login", { code: "code-0001" }))
      .statusCode,
    503,
  );
  assert.equal(
    (await app.inject("/api/config")).json().data.wechatLogin,
    false,
  );
  assert.throws(() =>
    readConfig({
      LINGOQUEST_DATABASE: ":memory:",
      LINGOQUEST_WECHAT_APPID: "wx123",
      LINGOQUEST_WECHAT_SECRET: SECRET,
    }),
  );
});

test("first WeChat visit gets a ticket to create or bind an account; later visits sign straight in", async (t) => {
  const { call, calls, app } = await fixture(
    t,
    { LINGOQUEST_WECHAT_APPID: APPID, LINGOQUEST_WECHAT_SECRET: SECRET },
    {
      "code-new": "openid-new",
      "code-old": "openid-old",
      "code-new-2": "openid-new",
    },
  );
  assert.equal((await app.inject("/api/config")).json().data.wechatLogin, true);
  assert.equal(
    (await call("POST", "/api/auth/wechat/login", { code: "code-new" }, web))
      .statusCode,
    400,
  );
  assert.equal(
    (await call("POST", "/api/auth/wechat/login", { code: "code-bad1" }))
      .statusCode,
    400,
  );
  const first = (
    await call("POST", "/api/auth/wechat/login", { code: "code-new" })
  ).json().data;
  assert.equal(first.linked, false);
  assert.equal(calls[0].searchParams.get("appid"), APPID);
  const created = await call("POST", "/api/auth/wechat/register", {
    ticket: first.ticket,
    username: "wx_learner",
    password: PASSWORD,
  });
  assert.equal(created.statusCode, 200, created.body);
  assert.ok(created.json().data.resetCode);
  assert.equal(created.json().data.user.username, "wx_learner");
  // The ticket is spent.
  assert.equal(
    (
      await call("POST", "/api/auth/wechat/register", {
        ticket: first.ticket,
        username: "other1",
        password: PASSWORD,
      })
    ).statusCode,
    400,
  );
  const again = (
    await call("POST", "/api/auth/wechat/login", { code: "code-new-2" })
  ).json().data;
  assert.equal(again.linked, true);
  assert.equal(again.user.username, "wx_learner");
  assert.ok(again.sessionToken);
  // The same account also signs in on the web with its password.
  assert.equal(
    (
      await call(
        "POST",
        "/api/auth/login",
        { account: "wx_learner", password: PASSWORD },
        web,
      )
    ).statusCode,
    200,
  );

  // Another WeChat binds to an existing web account after proving the password.
  await call(
    "POST",
    "/api/auth/register",
    { username: "webby", password: PASSWORD },
    web,
  );
  const ticket = (
    await call("POST", "/api/auth/wechat/login", { code: "code-old" })
  ).json().data.ticket;
  assert.equal(
    (
      await call("POST", "/api/auth/wechat/bind", {
        ticket,
        account: "webby",
        password: "wrong-pass-1",
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await call("POST", "/api/auth/wechat/bind", {
        ticket,
        account: "wx_learner",
        password: PASSWORD,
      })
    ).statusCode,
    409,
  );
  const bound = await call("POST", "/api/auth/wechat/bind", {
    ticket,
    account: "webby",
    password: PASSWORD,
  });
  assert.equal(bound.statusCode, 200, bound.body);
  const session = bound.json().data;
  assert.deepEqual(
    (await call("GET", "/api/me/wechat", undefined, mini, session)).json().data,
    { available: true, bound: true },
  );
  assert.equal(
    (await call("DELETE", "/api/me/wechat", undefined, mini, session))
      .statusCode,
    200,
  );
  assert.equal(
    (await call("POST", "/api/auth/wechat/login", { code: "code-old" })).json()
      .data.linked,
    false,
  );
});

test("AI role-play is hidden from the mini program unless the owner turns it on", async (t) => {
  const env = {
    LINGOQUEST_LLM_ENABLED: "true",
    LINGOQUEST_LLM_BASE_URL: "http://llm.test/v1",
    LINGOQUEST_LLM_API_KEY: "secret-key-123",
    LINGOQUEST_LLM_MODEL: "deepseek-chat",
  };
  for (const [flag, expected] of [
    [undefined, false],
    ["false", false],
    ["true", true],
  ]) {
    const { call } = await fixture(
      t,
      flag ? { ...env, LINGOQUEST_LLM_MINIPROGRAM: flag } : env,
    );
    const session = (
      await call("POST", "/api/auth/register", {
        username: "talker",
        password: PASSWORD,
      })
    ).json().data;
    const url = "/api/me/roleplay/capabilities";
    for (const channel of [undefined, "develop", "trial", "release"]) {
      const headers = channel
        ? { ...mini, "x-lingoquest-mp-env": channel }
        : mini;
      const caps = (await call("GET", url, undefined, headers, session)).json()
        .data;
      assert.equal(caps.enabled, expected, channel);
      if (expected) continue;
      assert.equal(caps.remainingTurns, 0);
      assert.equal(caps.reason, "not_configured");
      const start = await call(
        "POST",
        "/api/me/roleplay/sessions",
        {},
        headers,
        session,
      );
      assert.equal(start.statusCode, 503);
      assert.equal(start.json().error.code, "ROLEPLAY_NOT_CONFIGURED");
    }
    // The mini program's switch must not turn off web conversations.
    const login = await call(
      "POST",
      "/api/auth/login",
      { account: "talker", password: PASSWORD },
      web,
    );
    const browser = {
      ...web,
      cookie: login.headers["set-cookie"].split(";")[0],
      "x-account-id": session.user.id,
    };
    const result = await call("GET", url, undefined, browser);
    assert.equal(result.statusCode, 200);
    assert.equal(result.json().data.enabled, true);
  }
});

test("one-tap WeChat sign-in creates an account at once; a web password can be added later", async (t) => {
  const { call } = await fixture(
    t,
    { LINGOQUEST_WECHAT_APPID: APPID, LINGOQUEST_WECHAT_SECRET: SECRET },
    { "code-quick": "openid-quick", "code-quick-2": "openid-quick" },
  );
  const first = (
    await call("POST", "/api/auth/wechat/login", { code: "code-quick" })
  ).json().data;
  assert.equal(first.linked, false);
  // Half a choice is refused: a password without a name, or the reverse.
  assert.equal(
    (
      await call("POST", "/api/auth/wechat/register", {
        ticket: first.ticket,
        password: PASSWORD,
      })
    ).statusCode,
    400,
  );
  const quick = await call("POST", "/api/auth/wechat/register", {
    ticket: first.ticket,
  });
  assert.equal(quick.statusCode, 200, quick.body);
  const session = quick.json().data;
  assert.equal(session.created, true);
  assert.match(session.user.username, /^wx_[a-z2-9]{8}$/);
  assert.equal(session.user.passwordSet, false);
  assert.equal(session.resetCode, undefined);
  // Later visits sign straight in.
  const again = (
    await call("POST", "/api/auth/wechat/login", { code: "code-quick-2" })
  ).json().data;
  assert.equal(again.user.id, session.user.id);
  // Without a password the WeChat link cannot be removed (it would lock the learner out).
  assert.equal(
    (await call("DELETE", "/api/me/wechat", undefined, mini, session))
      .statusCode,
    409,
  );
  // Choose a web name and password once; the recovery code comes with it.
  const set = await call(
    "POST",
    "/api/me/password/set",
    { username: "Quick_One", password: PASSWORD },
    mini,
    session,
  );
  assert.equal(set.statusCode, 200, set.body);
  assert.equal(set.json().data.user.username, "quick_one");
  assert.equal(set.json().data.user.passwordSet, true);
  assert.ok(set.json().data.resetCode);
  assert.equal(
    (
      await call(
        "POST",
        "/api/me/password/set",
        { password: "Another2027?" },
        mini,
        session,
      )
    ).statusCode,
    409,
  );
  assert.equal(
    (
      await call(
        "POST",
        "/api/auth/login",
        { account: "quick_one", password: PASSWORD },
        web,
      )
    ).statusCode,
    200,
  );
});

test("a learner signed in with a password binds the WeChat they are using", async (t) => {
  const { call } = await fixture(
    t,
    { LINGOQUEST_WECHAT_APPID: APPID, LINGOQUEST_WECHAT_SECRET: SECRET },
    {
      "code-mine": "openid-mine",
      "code-mine-2": "openid-mine",
      "code-taken": "openid-taken",
    },
  );
  const session = (
    await call("POST", "/api/auth/register", {
      username: "binder",
      password: PASSWORD,
    })
  ).json().data;
  const bound = await call(
    "POST",
    "/api/me/wechat/bind",
    { code: "code-mine" },
    mini,
    session,
  );
  assert.equal(bound.statusCode, 200, bound.body);
  // Binding again with the same WeChat is harmless.
  assert.equal(
    (
      await call(
        "POST",
        "/api/me/wechat/bind",
        { code: "code-mine-2" },
        mini,
        session,
      )
    ).statusCode,
    200,
  );
  const login = (
    await call("POST", "/api/auth/wechat/login", { code: "code-mine" })
  ).json().data;
  assert.equal(login.user.username, "binder");
  // A WeChat that already owns a one-tap account is not silently moved.
  const ticket = (
    await call("POST", "/api/auth/wechat/login", { code: "code-taken" })
  ).json().data.ticket;
  await call("POST", "/api/auth/wechat/register", { ticket });
  const other = (
    await call("POST", "/api/auth/register", {
      username: "second",
      password: PASSWORD,
    })
  ).json().data;
  assert.equal(
    (
      await call(
        "POST",
        "/api/me/wechat/bind",
        { code: "code-taken" },
        mini,
        other,
      )
    ).statusCode,
    409,
  );
});

test("an administrator can rename, disable and restore someone who only signs in with WeChat", async (t) => {
  const { app, call } = await fixture(
    t,
    { LINGOQUEST_WECHAT_APPID: APPID, LINGOQUEST_WECHAT_SECRET: SECRET },
    { "code-friend": "openid-friend" },
  );
  const signIn = () =>
    call("POST", "/api/auth/wechat/login", { code: "code-friend" });
  const { ticket } = (await signIn()).json().data;
  const friend = (
    await call("POST", "/api/auth/wechat/register", { ticket })
  ).json().data.user;
  await call("POST", "/api/auth/register", {
    username: "owner1",
    password: PASSWORD,
  });
  app.context.db
    .prepare("UPDATE users SET role='superadmin' WHERE username='owner1'")
    .run();
  const owner = (
    await call("POST", "/api/auth/login", {
      account: "owner1",
      password: PASSWORD,
    })
  ).json().data;
  const change = (body) =>
    call(
      "PATCH",
      `/api/admin/users/${friend.id}`,
      { reason: "核对", ...body },
      mini,
      owner,
    );
  const renamed = await change({ name: "朋友小王" });
  assert.equal(renamed.statusCode, 200, renamed.body);
  assert.equal(renamed.json().data.name, "朋友小王");
  assert.equal(
    (await change({ status: "disabled" })).json().data.status,
    "disabled",
  );
  const refused = await signIn();
  assert.equal(refused.statusCode, 403);
  assert.match(refused.json().error.message, /已停用/);
  assert.equal(
    (await change({ status: "active" })).json().data.status,
    "active",
  );
  assert.equal((await signIn()).json().data.user.name, "朋友小王");
  // A reset hands the account over to the invitation, so WeChat waits until that is used.
  await call(
    "POST",
    `/api/admin/users/${friend.id}/activation`,
    { reason: "重设" },
    mini,
    owner,
  );
  assert.match((await signIn()).json().error.message, /邀请/);
  assert.equal((await change({ status: "active" })).statusCode, 409);
});

test("accounts that WeChat's own review signed in to are told apart from people", async (t) => {
  const { app, call } = await fixture(
    t,
    { LINGOQUEST_WECHAT_APPID: APPID, LINGOQUEST_WECHAT_SECRET: SECRET },
    { "code-person": "openid-person", "code-check": "openid-check" },
  );
  const check = {
    ...mini,
    "user-agent":
      "Mozilla/5.0 MicroMessenger/7.0 XWEB/1000/Tencent Security Team",
  };
  const join = async (code, headers) => {
    const { ticket } = (
      await call("POST", "/api/auth/wechat/login", { code }, headers)
    ).json().data;
    return (
      await call("POST", "/api/auth/wechat/register", { ticket }, headers)
    ).json().data.user.id;
  };
  const person = await join("code-person", mini);
  const reviewer = await join("code-check", check);
  // Signing in again keeps the account and its date.
  const again = (
    await call("POST", "/api/auth/wechat/login", { code: "code-person" })
  ).json().data;
  assert.equal(again.user.id, person);
  const { db } = app.context;
  const marked = db
    .prepare(
      "SELECT DISTINCT target_id FROM audit_events WHERE json_extract(details,'$.client')='wechat-review'",
    )
    .pluck()
    .all();
  assert.deepEqual(marked, [reviewer]);
  assert.equal(db.prepare("SELECT count(*) n FROM users").get().n, 2);
});
