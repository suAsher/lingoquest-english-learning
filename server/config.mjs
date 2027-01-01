import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { readPronunciationConfig } from "./pronunciation-config.mjs";
import { readRoleplayConfig, readSentenceConfig } from "./roleplay-config.mjs";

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
  // During the move to a domain the site answers on more than one address (IP and domain).
  const extraOrigins = (env.LINGOQUEST_EXTRA_ORIGINS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  for (const item of extraOrigins) {
    let extra;
    try {
      extra = new URL(item);
    } catch {
      throw new Error("LINGOQUEST_EXTRA_ORIGINS must list exact origins.");
    }
    if (extra.origin !== item || (production && extra.protocol !== "https:"))
      throw new Error(
        "Extra origins must be exact HTTP origins; production requires HTTPS.",
      );
  }
  let wechat;
  if (env.LINGOQUEST_WECHAT_APPID || env.LINGOQUEST_WECHAT_SECRET) {
    if (
      !/^wx[0-9a-f]{16}$/.test(env.LINGOQUEST_WECHAT_APPID ?? "") ||
      !/^[0-9a-f]{32}$/.test(env.LINGOQUEST_WECHAT_SECRET ?? "")
    )
      throw new Error("WeChat mini program AppID or AppSecret is malformed.");
    wechat = {
      appId: env.LINGOQUEST_WECHAT_APPID,
      secret: env.LINGOQUEST_WECHAT_SECRET,
    };
  }
  const contact = (env.LINGOQUEST_CONTACT ?? "").trim();
  if (contact.length > 120 || /[<>\u0000-\u001f]/.test(contact))
    throw new Error("LINGOQUEST_CONTACT must be one plain line.");
  const icp = (env.LINGOQUEST_ICP ?? "").trim();
  if (icp.length > 60 || /[<>\u0000-\u001f]/.test(icp))
    throw new Error("LINGOQUEST_ICP is not a plain filing number.");
  // Everyone has Pro until this moment; empty means memberships work as granted.
  let proUntil = null;
  if (env.LINGOQUEST_PRO_UNTIL) {
    const value = env.LINGOQUEST_PRO_UNTIL;
    const time = Date.parse(value);
    if (
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(value) ||
      Number.isNaN(time)
    )
      throw new Error(
        "LINGOQUEST_PRO_UNTIL must be a full time with a zone, such as 2027-03-01T00:00:00+08:00.",
      );
    proUntil = new Date(time).toISOString();
  }
  return {
    production,
    proUntil,
    origin,
    origins: [origin, ...extraOrigins],
    wechat,
    icp,
    contact,
    // AI in the mini program stays off until the platform's review allows it.
    miniProgramAi: env.LINGOQUEST_LLM_MINIPROGRAM === "true",
    host,
    database,
    ownerEmail,
    sessionSecret,
    encryptionKey,
    smtp,
    pronunciation: readPronunciationConfig(env),
    roleplay: readRoleplayConfig(env, production),
    sentence: readSentenceConfig(env),
    port: integer(env.PORT, 8787, 1, 65535),
    cookieName: production ? "__Host-lingoquest" : "lingoquest.dev",
    registrationEnabled: env.LINGOQUEST_REGISTRATION_ENABLED !== "false",
  };
}
