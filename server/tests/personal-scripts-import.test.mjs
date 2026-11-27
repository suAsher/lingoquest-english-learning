import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  chmodSync,
  symlinkSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { initializeAuthTables } from "../session.mjs";
import {
  importOwnerScript,
  readPrivateScriptFile,
  runImportCli,
} from "../import-personal-script.mjs";

const input = {
  title: "Private rehearsal",
  text: "Hello colleagues. It is nice to meet you.",
  study: { sentenceChecks: [], focusSentences: [], attempts: [] },
};
function fixture(t) {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  t.after(() => db.close());
  initializeAuthTables(db);
  const id = randomUUID(),
    stamp = "2026-11-11T00:00:00.000Z";
  db.prepare(
    "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES(?,?,?,'superadmin','pending',?,?)",
  ).run(id, "owner@example.test", "Owner", stamp, stamp);
  return {
    db,
    id,
    config: { ownerEmail: "owner@example.test" },
    now: () => new Date(stamp),
  };
}
test("owner import is private, pending-owner compatible, and idempotent after user editing", (t) => {
  const ctx = fixture(t),
    requestId = randomUUID();
  const first = importOwnerScript(ctx, input, requestId);
  assert.equal(first.revision, 1);
  assert.equal("text" in first, false);
  ctx.db
    .prepare("UPDATE personal_scripts SET content_json=?,revision=2 WHERE id=?")
    .run(JSON.stringify({ ...input, title: "My later edit" }), first.id);
  const again = importOwnerScript(ctx, input, requestId);
  assert.equal(again.id, first.id);
  assert.equal(again.revision, 2);
  assert.equal(
    ctx.db.prepare("SELECT count(*) n FROM personal_scripts").get().n,
    1,
  );
  assert.equal(
    JSON.parse(
      ctx.db.prepare("SELECT content_json FROM personal_scripts").get()
        .content_json,
    ).title,
    "My later edit",
  );
});
test("owner import refuses other identities, deleted or disabled owner, malformed IDs and data", (t) => {
  const ctx = fixture(t);
  assert.throws(() =>
    importOwnerScript(
      { ...ctx, config: { ownerEmail: "missing@example.test" } },
      input,
      randomUUID(),
    ),
  );
  for (const status of ["disabled", "deleted"]) {
    ctx.db.prepare("UPDATE users SET status=? WHERE id=?").run(status, ctx.id);
    assert.throws(() => importOwnerScript(ctx, input, randomUUID()));
  }
  ctx.db
    .prepare("UPDATE users SET status='active',role='user' WHERE id=?")
    .run(ctx.id);
  assert.throws(() => importOwnerScript(ctx, input, randomUUID()));
  ctx.db.prepare("UPDATE users SET role='superadmin' WHERE id=?").run(ctx.id);
  assert.throws(() => importOwnerScript(ctx, input, "invalid"));
  assert.throws(() =>
    importOwnerScript(ctx, { ...input, text: "" }, randomUUID()),
  );
  assert.equal(
    ctx.db.prepare("SELECT count(*) n FROM personal_scripts").get().n,
    0,
  );
});
test("private input file rejects public, oversized, symlinked, malformed and permissive paths", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "personal-script-import-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "draft.json");
  writeFileSync(path, JSON.stringify(input), { mode: 0o600 });
  assert.deepEqual(readPrivateScriptFile(path), input);
  assert.throws(() => readPrivateScriptFile("relative.json"));
  assert.throws(() => readPrivateScriptFile("/var/www/secret.json"));
  assert.throws(() => readPrivateScriptFile(dir));
  chmodSync(path, 0o644);
  assert.throws(() => readPrivateScriptFile(path));
  chmodSync(path, 0o600);
  const link = join(dir, "linked.json");
  symlinkSync(path, link);
  assert.throws(() => readPrivateScriptFile(link));
  writeFileSync(path, "not json");
  assert.throws(() => readPrivateScriptFile(path));
  writeFileSync(path, "x".repeat(140000));
  assert.throws(() => readPrivateScriptFile(path));
});
test("CLI validates arguments and imports with the configured existing database", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "personal-script-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await assert.rejects(runImportCli([]));
  const path = join(dir, "draft.json"),
    database = join(dir, "test.sqlite");
  writeFileSync(path, JSON.stringify(input), { mode: 0o600 });
  const db = new Database(database);
  initializeAuthTables(db);
  const id = randomUUID(),
    stamp = new Date().toISOString();
  db.prepare(
    "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES(?,?,?,'superadmin','pending',?,?)",
  ).run(id, "owner@example.test", "Owner", stamp, stamp);
  db.close();
  const env = {
    LINGOQUEST_DATABASE: database,
    LINGOQUEST_OWNER_EMAIL: "owner@example.test",
  };
  const result = await runImportCli(
    ["--input", path, "--request-id", randomUUID()],
    env,
  );
  assert.equal(result.revision, 1);
  assert.equal("text" in result, false);
  await assert.rejects(
    runImportCli(["--input", path, "--request-id", randomUUID()], {
      ...env,
      LINGOQUEST_DATABASE: join(dir, "missing.sqlite"),
    }),
  );
});
