import test from "node:test";
import assert from "node:assert/strict";
import * as OTPAuth from "otpauth";
import { initializeAuth } from "../auth.mjs";
import { setup } from "./auth-harness.mjs";
test("registration returns safe user and opaque sessions enforce account and CSRF", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await h.register();
  assert.equal(s.user.role, "user");
  assert.equal(s.user.emailVerified, false);
  assert.equal("password_hash" in s.user, false);
  const raw = s.cookie.split("=")[1];
  assert.equal(
    h.db
      .prepare("SELECT token_hash FROM sessions")
      .get()
      .token_hash.includes(raw),
    false,
  );
  assert.equal(
    (await h.request("GET", "/api/session", undefined, s)).json().data.user.id,
    s.user.id,
  );
  assert.equal(
    (await h.app.inject({ url: "/protected", headers: { cookie: s.cookie } }))
      .statusCode,
    409,
  );
  assert.equal(
    (
      await h.app.inject({
        method: "POST",
        url: "/api/auth/logout",
        headers: { cookie: s.cookie, "x-account-id": s.user.id },
      })
    ).statusCode,
    403,
  );
  assert.equal(
    (await h.request("POST", "/api/auth/logout", {}, s)).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    401,
  );
});
test("owner is reserved; credentials generic; persisted rate limit survives initialization", async (t) => {
  const h = await setup();
  t.after(h.close);
  const owner = await h.request("POST", "/api/auth/register", {
    email: "OWNER@example.com",
    name: "Owner",
    password: "River2026!",
  });
  assert.equal(owner.statusCode, 400);
  const s = await h.register();
  const a = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "bad-password",
  });
  const b = await h.request("POST", "/api/auth/login", {
    email: "missing@example.com",
    password: "bad-password",
  });
  assert.equal(a.body, b.body);
  for (let i = 0; i < 10; i++)
    await h.request("POST", "/api/auth/login", {
      email: s.user.email,
      password: "bad-password",
    });
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        email: s.user.email,
        password: "bad-password",
      })
    ).statusCode,
    429,
  );
  assert.ok(h.db.prepare("SELECT count(*) n FROM rate_limits").get().n > 0);
});
test("disabled users lose existing sessions; change password revokes other sessions", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await h.register();
  const login = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "River2026!",
  });
  const s2 = {
    ...login.json().data,
    cookie: login.headers["set-cookie"].split(";")[0],
  };
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/password/change",
        {
          currentPassword: "River2026!",
          newPassword: "Ocean2026!",
        },
        s,
      )
    ).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, s2)).statusCode,
    401,
  );
  const fresh = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "Ocean2026!",
  });
  assert.equal(fresh.statusCode, 200);
  h.db
    .prepare("UPDATE users SET status=? WHERE id=?")
    .run("disabled", s.user.id);
  assert.equal(
    (
      await h.request("GET", "/protected", undefined, {
        ...fresh.json().data,
        cookie: fresh.headers["set-cookie"].split(";")[0],
      })
    ).statusCode,
    401,
  );
});
test("SMTP missing is clearly disabled", async (t) => {
  const h = await setup();
  t.after(h.close);
  assert.equal(
    (
      await h.request("POST", "/api/auth/email/code", {
        email: "learner@example.com",
        purpose: "reset",
      })
    ).statusCode,
    503,
  );
});
test("email codes bind purpose and account, expire, limit attempts, and cannot replay", async (t) => {
  const sent = [];
  const h = await setup({
    mailTransport: {
      sendMail: async (message) => {
        sent.push(message);
      },
    },
  });
  t.after(h.close);
  const s = await h.register();
  const send = (purpose) =>
    h.request(
      "POST",
      "/api/auth/email/code",
      { email: s.user.email, purpose },
      s,
    );
  const code = () => sent.at(-1).text.match(/\b(\d{6})\b/)[1];
  assert.equal((await send("verify")).statusCode, 200);
  assert.equal((await send("verify")).statusCode, 429);
  const verification = code();
  assert.equal(
    (
      await h.request("POST", "/api/auth/email/login", {
        email: s.user.email,
        code: verification,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/email/verify",
        { code: verification },
        s,
      )
    ).json().data.user.emailVerified,
    true,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/email/verify",
        { code: verification },
        s,
      )
    ).statusCode,
    401,
  );
  assert.equal((await send("login")).statusCode, 200);
  const loginCode = code();
  const login = await h.request("POST", "/api/auth/email/login", {
    email: s.user.email,
    code: loginCode,
  });
  assert.equal(login.statusCode, 200, login.body);
  assert.equal(
    (
      await h.request("POST", "/api/auth/email/login", {
        email: s.user.email,
        code: loginCode,
      })
    ).statusCode,
    401,
  );
  h.advance(61000);
  assert.equal((await send("login")).statusCode, 200);
  const locked = code();
  const wrong = locked === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await h.request("POST", "/api/auth/email/login", {
          email: s.user.email,
          code: wrong,
        })
      ).statusCode,
      401,
    );
  assert.equal(
    (
      await h.request("POST", "/api/auth/email/login", {
        email: s.user.email,
        code: locked,
      })
    ).statusCode,
    401,
  );
  assert.equal((await send("reset")).statusCode, 200);
  const resetCode = code();
  h.advance(600001);
  assert.equal(
    (
      await h.request("POST", "/api/auth/password/reset", {
        email: s.user.email,
        code: resetCode,
        password: "Reset2026!",
      })
    ).statusCode,
    401,
  );
});
test("password reset revokes sessions and consumes challenge once; mail failures never pretend success", async (t) => {
  const sent = [];
  const h = await setup({
    mailTransport: { sendMail: async (m) => sent.push(m) },
  });
  t.after(h.close);
  const s = await h.register();
  const request = await h.request("POST", "/api/auth/email/code", {
    email: s.user.email,
    purpose: "reset",
  });
  assert.equal(request.statusCode, 200);
  const code = sent[0].text.match(/\b(\d{6})\b/)[1];
  assert.equal(
    (
      await h.request("POST", "/api/auth/password/reset", {
        email: s.user.email,
        code,
        password: "Reset2026!",
      })
    ).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/password/reset", {
        email: s.user.email,
        code,
        password: "Reset2026!",
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        email: s.user.email,
        password: "Reset2026!",
      })
    ).statusCode,
    200,
  );
  const unknown = await h.request("POST", "/api/auth/email/code", {
    email: "missing@example.com",
    purpose: "reset",
  });
  assert.equal(unknown.statusCode, 200);
  assert.equal(sent.length, 1);
  const failure = await setup({
    mailTransport: {
      sendMail: async () => {
        throw new Error("smtp password must not escape");
      },
    },
  });
  t.after(failure.close);
  const other = await failure.register();
  const error = await failure.request("POST", "/api/auth/email/code", {
    email: other.user.email,
    purpose: "reset",
  });
  assert.equal(error.statusCode, 200);
  assert.deepEqual(error.json().data, { accepted: true });
  assert.equal(error.body.includes("smtp password"), false);
  assert.equal(
    failure.db.prepare("SELECT attempts FROM mail_outbox").get().attempts,
    1,
  );
});
test("MFA enrollment revokes other sessions, admin checks latest role and requires recent verification", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await h.register();
  assert.equal((await h.request("POST", "/admin", {}, s)).statusCode, 403);
  const login = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "River2026!",
  });
  const s2 = {
    ...login.json().data,
    cookie: login.headers["set-cookie"].split(";")[0],
  };
  const prepared = await h.request(
    "POST",
    "/api/auth/mfa/prepare",
    { password: "River2026!" },
    s,
  );
  assert.equal(prepared.statusCode, 200, prepared.body);
  const otp = new OTPAuth.TOTP({
    secret: OTPAuth.Secret.fromBase32(prepared.json().data.secret),
  });
  const enrollment = await h.request(
    "POST",
    "/api/auth/mfa/enable",
    { code: otp.generate({ timestamp: +h.ctx.now() }) },
    s,
  );
  assert.equal(enrollment.statusCode, 200, enrollment.body);
  assert.equal(
    (await h.request("GET", "/protected", undefined, s2)).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/mfa/prepare",
        { password: "River2026!" },
        s,
      )
    ).statusCode,
    409,
  );
  h.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(s.user.id);
  assert.equal((await h.request("POST", "/admin", {}, s)).statusCode, 200);
  h.advance(600001);
  assert.equal((await h.request("POST", "/admin", {}, s)).statusCode, 403);
  const reauth = await h.request(
    "POST",
    "/api/auth/reauth",
    {
      password: "River2026!",
      totp: otp.generate({ timestamp: +h.ctx.now() }),
    },
    s,
  );
  assert.equal(reauth.statusCode, 200, reauth.body);
  assert.equal((await h.request("POST", "/admin", {}, s)).statusCode, 200);
  assert.equal(
    (await h.request("POST", "/api/auth/logout-all", {}, s)).statusCode,
    200,
  );
  assert.equal(
    (await h.request("GET", "/api/session", undefined, s)).json().data.user,
    null,
  );
});
test("expired enrollment, expired activation, invalid fields, production adapters fail closed", async (t) => {
  const h = await setup({ registrationEnabled: false });
  t.after(h.close);
  assert.equal(
    (
      await h.request("POST", "/api/auth/register", {
        email: "a@example.com",
        name: "A",
        password: "River2026!",
      })
    ).statusCode,
    403,
  );
  const h2 = await setup();
  t.after(h2.close);
  const s = await h2.register();
  assert.equal(
    (
      await h2.request("POST", "/api/auth/login", {
        email: "invalid",
        password: "x",
      })
    ).statusCode,
    400,
  );
  await h2.request(
    "POST",
    "/api/auth/mfa/prepare",
    { password: "River2026!" },
    s,
  );
  h2.advance(600001);
  assert.equal(
    (await h2.request("POST", "/api/auth/mfa/enable", { code: "123456" }, s))
      .statusCode,
    401,
  );
  assert.throws(
    () =>
      initializeAuth(
        {},
        { ...h2.ctx, config: { ...h2.ctx.config, production: true } },
      ),
    /forbidden/,
  );
});
test("session idle and absolute expiry follow current role and at most ten active sessions remain", async (t) => {
  const h = await setup();
  t.after(h.close);
  const s = await h.register();
  for (let i = 0; i < 10; i++) {
    h.advance(1);
    assert.equal(
      (
        await h.request("POST", "/api/auth/login", {
          email: s.user.email,
          password: "River2026!",
        })
      ).statusCode,
      200,
    );
  }
  assert.equal(
    h.db
      .prepare("SELECT count(*) n FROM sessions WHERE user_id=?")
      .get(s.user.id).n,
    10,
  );
  assert.equal(
    (await h.request("GET", "/protected", undefined, s)).statusCode,
    401,
  );
  h.advance(900001);
  const login = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "River2026!",
  });
  const current = {
    ...login.json().data,
    cookie: login.headers["set-cookie"].split(";")[0],
  };
  h.advance(12 * 3600000 + 1);
  assert.equal(
    (await h.request("GET", "/protected", undefined, current)).statusCode,
    401,
  );
  const again = await h.request("POST", "/api/auth/login", {
    email: s.user.email,
    password: "River2026!",
  });
  const admin = {
    ...again.json().data,
    cookie: again.headers["set-cookie"].split(";")[0],
  };
  h.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(s.user.id);
  h.advance(30 * 60000 + 1);
  assert.equal(
    (await h.request("GET", "/protected", undefined, admin)).statusCode,
    401,
  );
});
test("changing password invalidates outstanding reset codes and pending MFA enrollment", async (t) => {
  const sent = [];
  const h = await setup({
    mailTransport: { sendMail: async (message) => sent.push(message) },
  });
  t.after(h.close);
  const s = await h.register();
  await h.request("POST", "/api/auth/email/code", {
    email: s.user.email,
    purpose: "reset",
  });
  const code = sent[0].text.match(/\b(\d{6})\b/)[1];
  await h.request(
    "POST",
    "/api/auth/mfa/prepare",
    { password: "River2026!" },
    s,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/password/change",
        {
          currentPassword: "River2026!",
          newPassword: "Ocean2026!",
        },
        s,
      )
    ).statusCode,
    200,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/password/reset", {
        email: s.user.email,
        code,
        password: "stolen-old-reset-password",
      })
    ).statusCode,
    401,
  );
  assert.equal(
    h.db.prepare("SELECT mfa_pending FROM users WHERE id=?").get(s.user.id)
      .mfa_pending,
    null,
  );
});

test("public email acceptance neither waits for SMTP nor reveals recipient existence", async (t) => {
  let calls = 0;
  const h = await setup({
    mailTransport: {
      sendMail: async () => {
        calls++;
      },
    },
  });
  t.after(h.close);
  const s = await h.register();
  const registered = await h.app.inject({
    method: "POST",
    url: "/api/auth/email/code",
    payload: { email: s.user.email, purpose: "login" },
  });
  const unknown = await h.app.inject({
    method: "POST",
    url: "/api/auth/email/code",
    payload: { email: "unknown@example.com", purpose: "login" },
  });
  assert.equal(registered.statusCode, 200);
  assert.equal(registered.body, unknown.body);
  assert.deepEqual(registered.json().data, { accepted: true });
  assert.equal(calls, 0);
  assert.equal(h.db.prepare("SELECT count(*) n FROM mail_outbox").get().n, 1);
  await h.ctx.auth.flushMail();
  assert.equal(calls, 1);
});

test("sessions, login limits, and OTP attempt limits persist after closing and reopening SQLite", async (t) => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "auth-restart-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "auth.sqlite");
  const sent = [],
    config = {
      mailTransport: { sendMail: async (message) => sent.push(message) },
    };
  const before = await setup(config, path),
    s = await before.register();
  await before.request("POST", "/api/auth/email/code", {
    email: s.user.email,
    purpose: "login",
  });
  const code = sent[0].text.match(/\b(\d{6})\b/)[1],
    wrong = code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 4; i++)
    await before.request("POST", "/api/auth/email/login", {
      email: s.user.email,
      code: wrong,
    });
  for (let i = 0; i < 10; i++)
    await before.request("POST", "/api/auth/login", {
      email: s.user.email,
      password: "wrong-password",
    });
  await before.close();
  const after = await setup(config, path);
  t.after(after.close);
  assert.equal(
    (await after.request("GET", "/protected", undefined, s)).statusCode,
    200,
  );
  assert.equal(
    (
      await after.request("POST", "/api/auth/login", {
        email: s.user.email,
        password: "River2026!",
      })
    ).statusCode,
    429,
  );
  assert.equal(
    (
      await after.request("POST", "/api/auth/email/login", {
        email: s.user.email,
        code: wrong,
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (
      await after.request("POST", "/api/auth/email/login", {
        email: s.user.email,
        code,
      })
    ).statusCode,
    401,
  );
});
