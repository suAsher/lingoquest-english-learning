import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../app.mjs";
import { readConfig } from "../config.mjs";

const config = () => ({
  ...readConfig({ LINGOQUEST_DATABASE: ":memory:" }),
  testPasswordHasher: {
    hash: async (value) => `test:${value}`,
    verify: async (value, hash) => hash === `test:${value}`,
  },
});
const payload = {
  email: "learner@example.test",
  name: "Learner",
  password: "a long test passphrase",
};
const headers = {
  origin: "http://localhost:4173",
  "x-lingoquest-request": "1",
};

test("API applies no-store, structured errors and strict origin checks before mutations", async () => {
  const app = await createApp({ config: config() });
  try {
    const health = await app.inject("/api/health");
    assert.equal(health.statusCode, 200);
    assert.equal(health.headers["cache-control"], "no-store");
    assert.equal(health.json().data.status, "ok");
    for (const bad of [
      {},
      { origin: "https://evil.test", "x-lingoquest-request": "1" },
      { origin: headers.origin },
    ]) {
      const reply = await app.inject({
        method: "POST",
        url: "/api/auth/register",
        headers: bad,
        payload,
      });
      assert.equal(reply.statusCode, 403);
    }
    assert.equal(
      app.context.db.prepare("SELECT COUNT(*) AS n FROM users").get().n,
      0,
    );
    const unknown = await app.inject("/api/missing");
    assert.equal(unknown.statusCode, 404);
    assert.equal(unknown.json().success, false);
  } finally {
    await app.close();
  }
});

test("real route composition creates only free user and checks account and CSRF for writes", async () => {
  const app = await createApp({ config: config() });
  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers,
      payload: { ...payload, role: "superadmin", planId: "pro" },
    });
    assert.equal(response.statusCode, 200, response.body);
    const session = response.json().data;
    assert.equal(session.user.role, "user");
    assert.equal(session.membership.planId, "free");
    const cookie = response.cookies
      .map((item) => `${item.name}=${item.value}`)
      .join("; ");
    const signed = {
      ...headers,
      cookie,
      "x-account-id": session.user.id,
      "x-csrf-token": session.csrfToken,
    };
    const denied = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { ...signed, "x-csrf-token": "fake" },
      payload: {},
    });
    assert.equal(denied.statusCode, 403);
    const mismatch = await app.inject({
      url: "/api/me/progress",
      headers: { ...signed, "x-account-id": "another-user" },
    });
    assert.equal(mismatch.statusCode, 409);
    assert.equal(
      (await app.inject({ url: "/api/admin/users", headers: signed }))
        .statusCode,
      403,
    );
    assert.equal(
      (
        await app.inject({
          method: "POST",
          url: "/api/auth/logout",
          headers: signed,
          payload: {},
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (await app.inject({ url: "/api/session", headers: { cookie } })).json()
        .data.user,
      null,
    );
  } finally {
    await app.close();
  }
});

test("production refuses test adapters and malformed JSON is not an internal leak", async () => {
  await assert.rejects(
    createApp({ config: { ...config(), production: true } }),
    /Test auth/,
  );
  const app = await createApp({ config: config() });
  try {
    const reply = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      headers: { ...headers, "content-type": "application/json" },
      payload: "{bad",
    });
    assert.equal(reply.statusCode, 400);
    assert.equal(reply.body.includes("SyntaxError"), false);
    const disabled = await app.inject({
      method: "POST",
      url: "/api/auth/email/code",
      headers,
      payload: { email: payload.email, purpose: "login" },
    });
    assert.equal(disabled.statusCode, 503);
  } finally {
    await app.close();
  }
});
