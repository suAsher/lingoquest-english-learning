import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  statSync,
  existsSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import Database from "better-sqlite3";
import { initializeAuthTables } from "../session.mjs";

const serverDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "lingoquest-cli-entry-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const linked = join(directory, "api-current");
  symlinkSync(serverDirectory, linked, "dir");
  const database = join(directory, "private.sqlite"),
    ownerId = randomUUID();
  const db = new Database(database),
    stamp = new Date().toISOString();
  initializeAuthTables(db);
  db.prepare(
    "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES(?,?,?,'superadmin','pending',?,?)",
  ).run(ownerId, "owner@cli.example.test", "CLI test owner", stamp, stamp);
  db.close();
  const env = {
    NODE_ENV: "test",
    LINGOQUEST_DATABASE: database,
    LINGOQUEST_OWNER_EMAIL: "owner@cli.example.test",
    LINGOQUEST_SESSION_SECRET: "1".repeat(64),
    LINGOQUEST_ENCRYPTION_KEY: "2".repeat(64),
  };
  const run = (file, args) =>
    spawnSync(process.execPath, [join(linked, file), ...args], {
      env,
      encoding: "utf8",
      timeout: 15000,
    });
  return { directory, linked, database, ownerId, env, run };
}

test("private importer actually executes through the deployed api-current directory symlink", (t) => {
  const h = fixture(t),
    inputPath = join(h.directory, "input.json"),
    requestId = randomUUID();
  const text = "A private introduction stays out of command output.";
  writeFileSync(
    inputPath,
    JSON.stringify({
      title: "My private introduction",
      text,
      study: { sentenceChecks: [], focusSentences: [], attempts: [] },
    }),
    { mode: 0o600 },
  );
  const result = h.run("import-personal-script.mjs", [
    "--input",
    inputPath,
    "--request-id",
    requestId,
  ]);
  assert.equal(result.status, 0, result.stderr);
  const db = new Database(h.database);
  try {
    assert.equal(
      db
        .prepare("SELECT count(*) n FROM personal_scripts WHERE user_id=?")
        .get(h.ownerId).n,
      1,
    );
    const retry = h.run("import-personal-script.mjs", [
      "--input",
      inputPath,
      "--request-id",
      requestId,
    ]);
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(
      db
        .prepare("SELECT count(*) n FROM personal_scripts WHERE user_id=?")
        .get(h.ownerId).n,
      1,
    );
  } finally {
    db.close();
  }
  assert.match(result.stdout, /Owner private script available/);
  assert.equal(result.stdout.includes(text), false);
  assert.equal(result.stderr.includes(text), false);
});

test("owner activation executes through api-current and pending-owner renewal creates a private fresh handoff", (t) => {
  const h = fixture(t),
    firstPath = join(h.directory, "activation-one.txt"),
    secondPath = join(h.directory, "activation-two.txt");
  const first = h.run("owner.mjs", ["--output", firstPath]);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(existsSync(firstPath), true);
  assert.equal(statSync(firstPath).mode & 0o777, 0o600);
  const db = new Database(h.database);
  try {
    const oldHash = db
      .prepare("SELECT token_hash FROM activation_tokens WHERE user_id=?")
      .get(h.ownerId).token_hash;
    const second = h.run("owner.mjs", ["--output", secondPath]);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(statSync(secondPath).mode & 0o777, 0o600);
    const rows = db
      .prepare("SELECT token_hash FROM activation_tokens WHERE user_id=?")
      .all(h.ownerId);
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].token_hash, oldHash);
    assert.equal(
      db.prepare("SELECT status FROM users WHERE id=?").get(h.ownerId).status,
      "pending",
    );
    for (const result of [first, second]) {
      assert.match(
        result.stdout,
        /Owner activation written to private output file/,
      );
      assert.equal(result.stdout.includes("token="), false);
      assert.equal(result.stderr.includes("token="), false);
    }
    assert.notEqual(
      readFileSync(firstPath, "utf8"),
      readFileSync(secondPath, "utf8"),
    );
  } finally {
    db.close();
  }
});

test("CLI modules remain importable as libraries from Node stdin without running their commands", (t) => {
  const h = fixture(t);
  const source = ["owner.mjs", "import-personal-script.mjs"]
    .map(
      (file) =>
        `await import(${JSON.stringify(pathToFileURL(join(h.linked, file)).href)});`,
    )
    .join("\n");
  const result = spawnSync(process.execPath, ["--input-type=module", "-"], {
    env: h.env,
    input: source,
    encoding: "utf8",
    timeout: 15000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "");
});
