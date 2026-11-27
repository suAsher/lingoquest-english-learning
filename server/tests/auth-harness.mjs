import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import Database from "better-sqlite3";
import { initializeAuth } from "../auth.mjs";
export async function setup(overrides = {}, databasePath = ":memory:") {
  const app = Fastify();
  await app.register(cookie);
  const db = new Database(databasePath);
  let current = new Date("2026-11-06T08:00:00Z");
  const messages = [];
  const ctx = {
    db,
    now: () => current,
    audit() {},
    memberships: { get: () => ({ planId: "free" }) },
    config: {
      origin: "http://localhost",
      production: false,
      cookieName: "lingoquest",
      sessionSecret: "session-secret",
      encryptionKey: "encryption-key-32-bytes-for-tests-only",
      ownerEmail: "owner@example.com",
      registrationEnabled: true,
      testPasswordHasher: {
        hash: async (p) => `test:${p}`,
        verify: async (p, h) => h === `test:${p}`,
      },
      ...overrides,
    },
  };
  app.setErrorHandler((err, _req, reply) =>
    reply.code(err.statusCode ?? err.status ?? 500).send({
      success: false,
      error: { code: err.code, message: err.message },
    }),
  );
  initializeAuth(app, ctx);
  app.get("/protected", (req) => ({ id: ctx.auth.requireUser(req).id }));
  app.post("/admin", (req) => ({ id: ctx.auth.requireAdmin(req).id }));
  const request = (method, url, payload, session) =>
    app
      .inject({
        method,
        url,
        payload,
        headers: session
          ? {
              cookie: session.cookie,
              "x-account-id": session.user.id,
              "x-csrf-token": session.csrfToken,
            }
          : {},
      })
      .then(async (response) => {
        await ctx.auth.flushMail();
        return response;
      });
  const register = async (email = "learner@example.com") => {
    const response = await request("POST", "/api/auth/register", {
      email,
      name: "Learner",
      password: "River2026!",
    });
    assert.equal(response.statusCode, 200, response.body);
    return {
      ...response.json().data,
      cookie: response.headers["set-cookie"].split(";")[0],
    };
  };
  return {
    app,
    db,
    ctx,
    messages,
    request,
    register,
    advance: (ms) => {
      current = new Date(+current + ms);
    },
    close: async () => {
      await app.close();
      db.close();
    },
  };
}
