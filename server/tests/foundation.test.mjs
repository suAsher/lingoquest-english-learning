import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readConfig } from "../config.mjs";
import { openDatabase, createAudit, backupDatabase } from "../database.mjs";

const production = {
  NODE_ENV: "production",
  LINGOQUEST_ORIGIN: "https://example.test",
  LINGOQUEST_DATABASE: "/var/lib/lingoquest/test.sqlite",
  LINGOQUEST_SESSION_SECRET: "a".repeat(64),
  LINGOQUEST_ENCRYPTION_KEY: "b".repeat(64),
  LINGOQUEST_OWNER_EMAIL: "owner@example.test",
};
test("production config requires independent secrets and HTTPS", () => {
  assert.equal(readConfig(production).cookieName, "__Host-lingoquest");
  for (const key of [
    "LINGOQUEST_SESSION_SECRET",
    "LINGOQUEST_ENCRYPTION_KEY",
    "LINGOQUEST_OWNER_EMAIL",
    "LINGOQUEST_DATABASE",
  ]) {
    assert.throws(() => readConfig({ ...production, [key]: "" }));
  }
  assert.throws(() =>
    readConfig({ ...production, LINGOQUEST_ORIGIN: "http://example.test" }),
  );
  assert.throws(() =>
    readConfig({ ...production, LINGOQUEST_HOST: "0.0.0.0" }),
  );
  assert.throws(() =>
    readConfig({
      ...production,
      LINGOQUEST_DATABASE: "/var/www/site/data.sqlite",
    }),
  );
  assert.throws(() => readConfig({ ...production, SMTP_HOST: "smtp.test" }));
});
test("config normalizes email and restricts SMTP and runtime options", () => {
  const config = readConfig({
    ...production,
    LINGOQUEST_OWNER_EMAIL: " OWNER@Example.test ",
    SMTP_HOST: "smtp.test",
    SMTP_PORT: "465",
    SMTP_USER: "sender",
    SMTP_PASS: "opaque",
    SMTP_FROM: "sender@example.test",
    SMTP_SECURE: "true",
  });
  assert.equal(config.ownerEmail, "owner@example.test");
  assert.equal(config.smtp.secure, true);
  assert.equal(config.port, 8787);
  assert.throws(() => readConfig({ ...production, PORT: "-1" }));
  assert.throws(() =>
    readConfig({
      ...production,
      LINGOQUEST_ORIGIN: "https://example.test/path",
    }),
  );
});
test("SQLite migration is repeatable, audit redacts secrets, backup restores", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lingoquest-db-"));
  let db;
  let restored;
  try {
    db = openDatabase(join(dir, "data.sqlite"));
    const audit = createAudit(db, () => new Date("2026-11-06T00:00:00Z"));
    audit("owner", "user.updated", "user", {
      reason: "correct name",
      password: "sensitive",
      nested: { token: "private", count: 1 },
    });
    const record = db.prepare("SELECT * FROM audit_events").get();
    assert.equal(record.created_at, "2026-11-06T00:00:00.000Z");
    assert.equal(record.details.includes("sensitive"), false);
    assert.equal(record.details.includes("private"), false);
    assert.match(record.details, /correct name/);
    await backupDatabase(db, join(dir, "backup.sqlite"));
    assert.equal((await stat(join(dir, "backup.sqlite"))).mode & 0o777, 0o600);
    restored = openDatabase(join(dir, "backup.sqlite"));
    assert.equal(
      restored.prepare("SELECT COUNT(*) AS n FROM audit_events").get().n,
      1,
    );
    assert.equal(restored.pragma("integrity_check", { simple: true }), "ok");
  } finally {
    restored?.close();
    db?.close();
    await rm(dir, { recursive: true, force: true });
  }
});
