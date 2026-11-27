import Database from "better-sqlite3";
import { chmodSync, mkdirSync, existsSync } from "node:fs";
import { chmod } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";

export function openDatabase(path) {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    if (existsSync(path)) chmodSync(path, 0o600);
  }
  const db = new Database(path);
  if (path !== ":memory:") chmodSync(path, 0o600);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  db.exec(`CREATE TABLE IF NOT EXISTS audit_events (
    id TEXT PRIMARY KEY, actor_id TEXT, action TEXT NOT NULL,
    target_id TEXT, details TEXT NOT NULL, created_at TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS audit_events_created ON audit_events(created_at DESC);`);
  return db;
}

function cleanDetails(value, depth = 0) {
  if (depth > 4) return "[limited]";
  if (typeof value === "string") return value.slice(0, 1000);
  if (Array.isArray(value))
    return value.slice(0, 30).map((item) => cleanDetails(item, depth + 1));
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key]) =>
            !/password|secret|token|recovery|otp|credential/i.test(key),
        )
        .slice(0, 30)
        .map(([key, item]) => [key, cleanDetails(item, depth + 1)]),
    );
  return value ?? null;
}

export function createAudit(db, now = () => new Date()) {
  const insert = db.prepare(
    "INSERT INTO audit_events(id,actor_id,action,target_id,details,created_at) VALUES(?,?,?,?,?,?)",
  );
  return (actorId, action, targetId, details = {}) =>
    insert.run(
      randomUUID(),
      actorId ?? null,
      action,
      targetId ?? null,
      JSON.stringify(cleanDetails(details)),
      now().toISOString(),
    );
}

export async function backupDatabase(db, destination) {
  mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
  if (existsSync(destination))
    throw new Error("Backup destination already exists.");
  await db.backup(destination);
  await chmod(destination, 0o600);
}
