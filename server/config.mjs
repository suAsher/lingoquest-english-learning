import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { readPronunciationConfig } from "./pronunciation-config.mjs";
import { readRoleplayConfig } from "./roleplay-config.mjs";

function integer(value, fallback, min, max) {
  const parsed = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max)
    throw new Error("Invalid numeric server configuration.");
  return parsed;
}

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === "production";
  const origin =
    env.LINGOQUEST_ORIGIN || (production ? "" : "http://localhost:4173");
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw new Error("LINGOQUEST_ORIGIN is required.");
  }
  if (
    url.origin !== origin ||
    (production && url.protocol !== "https:") ||
    !["http:", "https:"].includes(url.protocol)
  ) {
    throw new Error(
      "Origin must be an exact HTTP origin; production requires HTTPS.",
    );
  }
  const host = env.LINGOQUEST_HOST || "127.0.0.1";
  if (production && host !== "127.0.0.1")
    throw new Error("Production API must bind loopback.");
  const database =
    env.LINGOQUEST_DATABASE ||
    (production ? "" : resolve("data/lingoquest.sqlite"));
  if (
    !database ||
    (production &&
      (database !== resolve(database) ||
        /\/var\/www\/|\/(public|dist)\//.test(database)))
  ) {
    throw new Error("A private absolute production database path is required.");
  }
  const sessionSecret =
    env.LINGOQUEST_SESSION_SECRET ||
    (production ? "" : randomBytes(32).toString("hex"));
  const encryptionKey =
    env.LINGOQUEST_ENCRYPTION_KEY ||
    (production ? "" : randomBytes(32).toString("hex"));
  if (
    !/^[a-f0-9]{64}$/i.test(sessionSecret) ||
    !/^[a-f0-9]{64}$/i.test(encryptionKey) ||
    sessionSecret === encryptionKey
  ) {
    throw new Error(
      "Independent 32-byte hexadecimal session and encryption secrets are required.",
    );
  }
  const ownerEmail = (
    env.LINGOQUEST_OWNER_EMAIL || (production ? "" : "owner@example.test")
  )
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail) || ownerEmail.length > 254)
    throw new Error("Valid owner email required.");
  let smtp;
  if (env.SMTP_HOST) {
    if (!env.SMTP_FROM || !env.SMTP_USER || !env.SMTP_PASS)
      throw new Error("SMTP configuration is incomplete.");
    const secure = env.SMTP_SECURE === "true";
    const port = integer(env.SMTP_PORT, secure ? 465 : 587, 1, 65535);
    if (production && !secure && port !== 587)
      throw new Error("SMTP must use implicit TLS or STARTTLS.");
    smtp = {
      host: env.SMTP_HOST,
      port,
      secure,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      from: env.SMTP_FROM,
    };
  }
  return {
    production,
    origin,
    host,
    database,
    ownerEmail,
    sessionSecret,
    encryptionKey,
    smtp,
    pronunciation: readPronunciationConfig(env),
    roleplay: readRoleplayConfig(env, production),
    port: integer(env.PORT, 8787, 1, 65535),
    cookieName: production ? "__Host-lingoquest" : "lingoquest.dev",
    registrationEnabled: env.LINGOQUEST_REGISTRATION_ENABLED !== "false",
  };
}
