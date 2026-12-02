import test from "node:test";
import assert from "node:assert/strict";
import * as OTPAuth from "otpauth";
import { createCipher } from "../security.mjs";
import { setup } from "./auth-harness.mjs";

const password = "River2026!";
const sessionOf = (response, nested = false) => ({
  ...(nested ? response.json().data.session : response.json().data),
  cookie: response.headers["set-cookie"].split(";")[0],
});

test("password activation still rejects expired, rotated and invalid invitation tokens", async (t) => {
  const h = await setup();
  t.after(h.close);
  const learner = await h.register();
  h.db
    .prepare("UPDATE users SET status='pending',password_hash=NULL WHERE id=?")
    .run(learner.user.id);
  const first = h.ctx.auth.issueActivation(learner.user.id);
  const second = h.ctx.auth.issueActivation(learner.user.id);
  h.advance(86400001);
  for (const token of [
    first.activationToken,
    second.activationToken,
    "invalid".repeat(8),
  ]) {
    assert.equal(
      (await h.request("POST", "/api/auth/activation/prepare", { token }))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await h.request("POST", "/api/auth/activate", {
          token,
          name: "Learner",
          password,
        })
      ).statusCode,
      400,
    );
  }
  assert.equal(
    h.db.prepare("SELECT status FROM users WHERE id=?").get(learner.user.id)
      .status,
    "pending",
  );
});

test("invitations activate with password only and discard legacy prepared MFA", async (t) => {
  for (const role of ["user", "admin", "superadmin"]) {
    await t.test(role, async (t) => {
      const h = await setup();
      t.after(h.close);
      h.db
        .prepare(
          "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES('owner','owner@example.com','Owner',?,'pending',?,?)",
        )
        .run(role, h.ctx.now().toISOString(), h.ctx.now().toISOString());
      const { activationToken } = h.ctx.auth.issueActivation("owner");
      const cipher = createCipher(h.ctx.config.encryptionKey);
      h.db
        .prepare("UPDATE activation_tokens SET mfa_secret=?")
        .run(cipher.encrypt("LEGACYSETUPSECRET"));
      const prep = await h.request("POST", "/api/auth/activation/prepare", {
        token: activationToken,
      });
      assert.equal(prep.statusCode, 200, prep.body);
      assert.deepEqual(prep.json().data, {
        email: "owner@example.com",
        username: null,
        name: "Owner",
        role,
      });
      const body = { token: activationToken, name: "Owner", password };
      assert.equal(
        (
          await h.request("POST", "/api/auth/activate", {
            ...body,
            password: "1234567890",
          })
        ).statusCode,
        400,
      );
      const active = await h.request("POST", "/api/auth/activate", body);
      assert.equal(active.statusCode, 200, active.body);
      const session = sessionOf(active, true);
      assert.equal(session.user.role, role);
      assert.equal(session.user.mfaEnabled, false);
      assert.equal(active.json().data.recoveryCodes, undefined);
      const user = h.db.prepare("SELECT * FROM users WHERE id='owner'").get();
      assert.equal(user.mfa_secret, null);
      assert.equal(user.mfa_counter, -1);
      assert.equal(user.recovery_hashes, "[]");
      const used = h.db
        .prepare("SELECT used,mfa_secret FROM activation_tokens")
        .get();
      assert.deepEqual(used, { used: 1, mfa_secret: null });
      assert.equal(
        (await h.request("POST", "/api/auth/activate", body)).statusCode,
        400,
      );
      assert.equal(
        (await h.request("POST", "/admin", {}, session)).statusCode,
        role === "user" ? 403 : 200,
      );
    });
  }
});

test("password-only administrator login requires correct credentials and recent password for writes", async (t) => {
  const h = await setup();
  t.after(h.close);
  const learner = await h.register();
  assert.equal(
    (await h.request("POST", "/admin", {}, learner)).statusCode,
    403,
  );
  h.db
    .prepare("UPDATE users SET role='superadmin' WHERE id=?")
    .run(learner.user.id);
  const credentials = { email: learner.user.email, password };
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        ...credentials,
        password: "wrong",
      })
    ).statusCode,
    401,
  );
  const login = await h.request("POST", "/api/auth/login", credentials);
  assert.equal(login.statusCode, 200, login.body);
  const session = sessionOf(login);
  assert.ok(session.reauthUntil);
  assert.equal(
    (await h.request("POST", "/admin", {}, session)).statusCode,
    200,
  );
  assert.equal(
    (
      await h.app.inject({
        method: "POST",
        url: "/admin",
        payload: {},
        headers: { cookie: session.cookie, "x-account-id": session.user.id },
      })
    ).statusCode,
    403,
  );
  h.advance(600001);
  const expired = await h.request("POST", "/admin", {}, session);
  assert.equal(expired.statusCode, 403);
  assert.equal(expired.json().error.code, "REAUTH_REQUIRED");
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/reauth",
        { password: "wrong" },
        session,
      )
    ).statusCode,
    401,
  );
  assert.equal(
    (await h.request("POST", "/api/auth/reauth", { password }, session))
      .statusCode,
    200,
  );
  assert.equal(
    (await h.request("POST", "/admin", {}, session)).statusCode,
    200,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/password/change",
        { currentPassword: password, newPassword: "Ocean2026!" },
        session,
      )
    ).statusCode,
    200,
  );
  assert.equal(
    (await h.request("POST", "/admin", {}, session)).statusCode,
    401,
  );
});

test("email-only admin login does not grant recent verification; password reauth does", async (t) => {
  const sent = [];
  const h = await setup({
    mailTransport: { sendMail: async (mail) => sent.push(mail) },
  });
  t.after(h.close);
  const learner = await h.register();
  h.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(learner.user.id);
  assert.equal(
    (
      await h.request("POST", "/api/auth/email/code", {
        email: learner.user.email,
        purpose: "login",
      })
    ).statusCode,
    200,
  );
  const code = sent[0].text.match(/\b(\d{6})\b/)[1];
  const login = await h.request("POST", "/api/auth/email/login", {
    email: learner.user.email,
    code,
  });
  assert.equal(login.statusCode, 200, login.body);
  const session = sessionOf(login);
  assert.equal(session.reauthUntil, null);
  assert.equal(
    (await h.request("POST", "/admin", {}, session)).json().error.code,
    "REAUTH_REQUIRED",
  );
  assert.equal(
    (await h.request("POST", "/api/auth/reauth", { password }, session))
      .statusCode,
    200,
  );
  assert.equal(
    (await h.request("POST", "/admin", {}, session)).statusCode,
    200,
  );
});

test("explicitly enrolled administrators still require MFA and reject replay or reused recovery codes", async (t) => {
  const h = await setup();
  t.after(h.close);
  const session = await h.register();
  h.db
    .prepare("UPDATE users SET role='superadmin' WHERE id=?")
    .run(session.user.id);
  const prep = await h.request(
    "POST",
    "/api/auth/mfa/prepare",
    { password },
    session,
  );
  assert.equal(prep.statusCode, 200, prep.body);
  const otp = new OTPAuth.TOTP({
    secret: OTPAuth.Secret.fromBase32(prep.json().data.secret),
  });
  const code = () => otp.generate({ timestamp: +h.ctx.now() });
  const enabled = await h.request(
    "POST",
    "/api/auth/mfa/enable",
    { code: code() },
    session,
  );
  assert.equal(enabled.statusCode, 200, enabled.body);
  const { recoveryCodes } = enabled.json().data;
  assert.equal(recoveryCodes.length, 10);
  const credentials = { email: session.user.email, password };
  assert.equal(
    (await h.request("POST", "/api/auth/login", credentials)).statusCode,
    401,
  );
  assert.equal(
    (
      await h.request("POST", "/api/auth/login", {
        ...credentials,
        totp: code(),
      })
    ).statusCode,
    401,
  );
  assert.equal(
    (await h.request("POST", "/api/auth/reauth", { password }, session))
      .statusCode,
    401,
  );
  assert.equal(
    (
      await h.request(
        "POST",
        "/api/auth/password/change",
        { currentPassword: password, newPassword: "Ocean2026!" },
        session,
      )
    ).statusCode,
    401,
  );
  h.advance(30001);
  const login = await h.request("POST", "/api/auth/login", {
    ...credentials,
    totp: code(),
  });
  assert.equal(login.statusCode, 200, login.body);
  assert.ok(login.json().data.reauthUntil);
  const recovery = { ...credentials, recoveryCode: recoveryCodes[0] };
  assert.equal(
    (await h.request("POST", "/api/auth/login", recovery)).statusCode,
    200,
  );
  assert.equal(
    (await h.request("POST", "/api/auth/login", recovery)).statusCode,
    401,
  );
});
