import Fastify from "fastify";
import cookie from "@fastify/cookie";
import { readConfig } from "./config.mjs";
import { openDatabase, createAudit } from "./database.mjs";
import { HttpError, errorResponse } from "./errors.mjs";
import { initializeAuth } from "./auth.mjs";
import { createRateLimiter } from "./session.mjs";
import { initializeBilling } from "./billing.mjs";
import { initializeProgress } from "./progress.mjs";
import { initializePersonalScripts } from "./personal-scripts.mjs";
import { initializePronunciation } from "./pronunciation.mjs";
import { initializeRoleplay } from "./roleplay.mjs";

export async function createApp({
  config = readConfig(),
  db: suppliedDb,
  now = () => new Date(),
  pronunciationFetch,
  roleplayFetch,
} = {}) {
  if (config.production && pronunciationFetch)
    throw new Error("Test speech transports are disabled in production.");
  if (config.production && roleplayFetch)
    throw new Error("Test model transports are disabled in production.");
  const db = suppliedDb ?? openDatabase(config.database);
  const app = Fastify({
    logger: false,
    bodyLimit: 32_768,
    requestTimeout: 30_000,
    connectionTimeout: 10_000,
    keepAliveTimeout: 5_000,
    trustProxy: config.production ? ["127.0.0.1", "::1"] : false,
  });
  const ctx = {
    db,
    config,
    now,
    audit: createAudit(db, now),
    pronunciationFetch,
    roleplayFetch,
  };
  const rate = createRateLimiter(ctx);
  app.decorate("context", ctx);
  app.setErrorHandler((error, _request, reply) => errorResponse(error, reply));
  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({
      success: false,
      error: { code: "NOT_FOUND", message: "接口不存在。" },
    }),
  );
  app.addHook("onRoute", (route) => {
    if (route.url === "/api/me/progress" && route.method === "PUT")
      route.bodyLimit = 8_100_000;
  });
  app.addHook("onRequest", async (request, reply) => {
    reply.header("Cache-Control", "no-store");
    reply.header("Pragma", "no-cache");
    reply.header("X-Content-Type-Options", "nosniff");
    rate(`api:${request.ip}`, 240, 60_000);
    if (!["GET", "HEAD"].includes(request.method)) {
      if (
        request.headers.origin !== config.origin ||
        request.headers["x-lingoquest-request"] !== "1"
      ) {
        throw new HttpError(
          403,
          "ORIGIN_REJECTED",
          "请求来源验证失败，请从应用内重试。",
        );
      }
      if (request.method === "OPTIONS")
        throw new HttpError(403, "CROSS_ORIGIN_DISABLED", "不支持跨站请求。");
    }
  });
  if (!suppliedDb) app.addHook("onClose", async () => db.close());
  try {
    await app.register(cookie);
    initializeAuth(app, ctx);
    ctx.memberships = initializeBilling(app, ctx);
    initializeProgress(app, ctx);
    initializePersonalScripts(app, ctx);
    initializePronunciation(app, ctx);
    initializeRoleplay(app, ctx);
    app.get("/api/health", () => {
      db.prepare("SELECT 1").get();
      return { success: true, data: { status: "ok", version: "0.24.0" } };
    });
    app.get("/api/config", () => {
      const payments = db
        .prepare(
          "SELECT enabled,support_text FROM billing_payment_settings WHERE id=1",
        )
        .get();
      return {
        success: true,
        data: {
          registrationEnabled: config.registrationEnabled,
          emailOtpEnabled: ctx.auth.emailEnabled,
          smsEnabled: false,
          usernameLogin: true,
          manualPaymentsEnabled: Boolean(payments?.enabled),
          supportText: payments?.support_text || "请联系站点管理员。",
        },
      };
    });
    await app.ready();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
