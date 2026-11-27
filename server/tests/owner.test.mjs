import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, stat, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const ownerScript = fileURLToPath(new URL("../owner.mjs", import.meta.url));
import Database from "better-sqlite3";
import { initializeAuthTables } from "../session.mjs";
import { reserveOwner } from "../owner.mjs";

test("owner bootstrap is reserved pending and token written only to private file", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "owner-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = new Database(":memory:");
  t.after(() => db.close());
  initializeAuthTables(db);
  const output = join(dir, "activation.txt");
  const result = await reserveOwner(
    {
      db,
      config: {
        ownerEmail: "owner@example.com",
        origin: "https://example.com",
      },
      now: () => new Date("2026-11-06T00:00:00Z"),
    },
    output,
  );
  assert.equal("activationToken" in result, false);
  const file = await readFile(output, "utf8");
  assert.match(file, /https:\/\/example.com/);
  assert.match(file, /activate\?token=/);
  assert.equal((await stat(output)).mode & 0o777, 0o600);
  assert.equal(
    db.prepare("SELECT role,status,password_hash FROM users").get().role,
    "superadmin",
  );
  assert.equal(db.prepare("SELECT status FROM users").get().status, "pending");
  const token = file.match(/token=([A-Za-z0-9_-]+)/)[1];
  assert.equal(
    db
      .prepare("SELECT token_hash FROM activation_tokens")
      .get()
      .token_hash.includes(token),
    false,
  );
  await assert.rejects(() =>
    reserveOwner(
      {
        db,
        config: {
          ownerEmail: "owner@example.com",
          origin: "https://example.com",
        },
        now: () => new Date(),
      },
      output,
    ),
  );
});

test("owner bootstrap rejects existing active identity and existing output without modification", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "owner-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = new Database(":memory:");
  t.after(() => db.close());
  initializeAuthTables(db);
  db.prepare(
    "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES('x','owner@example.com','Other','user','active','x','x')",
  ).run();
  const output = join(dir, "exists");
  await writeFile(output, "keep");
  await assert.rejects(() =>
    reserveOwner(
      {
        db,
        config: {
          ownerEmail: "owner@example.com",
          origin: "https://example.com",
        },
        now: () => new Date(),
      },
      output,
    ),
  );
  assert.equal(await readFile(output, "utf8"), "keep");
  assert.equal(
    db.prepare("SELECT count(*) n FROM activation_tokens").get().n,
    0,
  );
});

test("actual owner CLI emits no token and refuses overwrite", async (t) => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const run = promisify(execFile),
    dir = await mkdtemp(join(tmpdir(), "owner-cli-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const output = join(dir, "activation.txt");
  const env = {
    ...process.env,
    NODE_ENV: "production",
    LINGOQUEST_ORIGIN: "https://app.example.test",
    LINGOQUEST_DATABASE: join(dir, "test.sqlite"),
    LINGOQUEST_OWNER_EMAIL: "owner@example.com",
    LINGOQUEST_SESSION_SECRET: "a".repeat(64),
    LINGOQUEST_ENCRYPTION_KEY: "b".repeat(64),
  };
  const result = await run(
    process.execPath,
    [ownerScript, "--output", output],
    { env },
  );
  const file = await readFile(output, "utf8");
  assert.match(file, /#\/activate\?token=/);
  const token = file.match(/token=([A-Za-z0-9_-]+)/)[1];
  assert.equal(result.stdout.includes(token), false);
  assert.equal(result.stderr, "");
  await assert.rejects(
    () => run(process.execPath, [ownerScript, "--output", output], { env }),
    /Output file already exists/,
  );
  await assert.rejects(
    () => run(process.execPath, [ownerScript], { env }),
    /Usage:/,
  );
});
