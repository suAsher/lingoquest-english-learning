import { createHash, randomUUID } from "node:crypto";
import { HttpError } from "./errors.mjs";
import { createRateLimiter } from "./session.mjs";
import {
  normalizeScriptInput,
  parseScriptDocument,
  carryStudy,
  emptyStudy,
} from "./runtime/scripts-validator.mjs";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MAX_SCRIPTS = 20;
const invalid = () =>
  new HttpError(
    400,
    "INVALID_SCRIPT",
    "讲稿内容无效，请检查标题、正文和练习记录。",
  );
const missing = () =>
  new HttpError(404, "SCRIPT_NOT_FOUND", "这篇讲稿不存在或已删除。");
const conflict = () =>
  new HttpError(
    409,
    "SCRIPT_CONFLICT",
    "讲稿已有新版本，请保留当前内容并重新读取后再保存。",
  );
function identifier(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw invalid();
  return value;
}
function expected(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw invalid();
  return value;
}
function body(value, keys) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw invalid();
  return value;
}
function normalize(value) {
  try {
    return normalizeScriptInput(value);
  } catch {
    throw invalid();
  }
}

/** Every repository operation binds its owner separately from the document ID. */
export function createPersonalScriptStore(ctx) {
  const { db } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS personal_scripts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    revision INTEGER NOT NULL CHECK(revision >= 1),
    content_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id,request_id)
  ); CREATE INDEX IF NOT EXISTS personal_scripts_user ON personal_scripts(user_id,updated_at DESC);
  CREATE TABLE IF NOT EXISTS personal_script_tombstones (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL,
    deleted_at TEXT NOT NULL,
    PRIMARY KEY(user_id,request_id)
  );`);
  // Development snapshots may predate request fingerprints. A NULL fingerprint
  // rejects retries safely because the original create body cannot be inferred.
  if (
    !db
      .prepare("PRAGMA table_info(personal_scripts)")
      .all()
      .some((column) => column.name === "request_hash")
  )
    db.exec("ALTER TABLE personal_scripts ADD COLUMN request_hash TEXT");
  const row = (userId, id) =>
    db
      .prepare("SELECT * FROM personal_scripts WHERE user_id=? AND id=?")
      .get(userId, id);
  const document = (record) =>
    parseScriptDocument({
      ...JSON.parse(record.content_json),
      id: record.id,
      revision: record.revision,
      createdAt: record.created_at,
      updatedAt: record.updated_at,
    });
  function current(userId, id, revision) {
    const saved = row(userId, identifier(id));
    if (!saved) throw missing();
    if (saved.revision !== expected(revision)) throw conflict();
    return saved;
  }
  const list = (userId) =>
    db
      .prepare(
        "SELECT * FROM personal_scripts WHERE user_id=? ORDER BY updated_at DESC,rowid DESC LIMIT ?",
      )
      .all(userId, MAX_SCRIPTS)
      .map(document);
  function pruneTombstones(userId) {
    const cutoff = new Date(+ctx.now() - 30 * 24 * 3600_000).toISOString();
    db.prepare(
      "DELETE FROM personal_script_tombstones WHERE user_id=? AND deleted_at<=?",
    ).run(userId, cutoff);
    db.prepare(
      `DELETE FROM personal_script_tombstones WHERE user_id=? AND rowid IN (
      SELECT rowid FROM personal_script_tombstones WHERE user_id=? ORDER BY deleted_at DESC,rowid DESC LIMIT -1 OFFSET 1000
    )`,
    ).run(userId, userId);
  }
  const create = db.transaction((userId, value, requestId = randomUUID()) => {
    identifier(requestId);
    const input = normalize(value);
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");
    pruneTombstones(userId);
    if (
      db
        .prepare(
          "SELECT 1 FROM personal_script_tombstones WHERE user_id=? AND request_id=?",
        )
        .get(userId, requestId)
    )
      throw new HttpError(
        410,
        "SCRIPT_DELETED",
        "这次创建的讲稿已被删除，请重新新建讲稿。",
      );
    const existing = db
      .prepare(
        "SELECT * FROM personal_scripts WHERE user_id=? AND request_id=?",
      )
      .get(userId, requestId);
    if (existing) {
      if (existing.request_hash !== fingerprint) throw conflict();
      return document(existing);
    }
    const count = db
      .prepare("SELECT count(*) n FROM personal_scripts WHERE user_id=?")
      .get(userId).n;
    if (count >= MAX_SCRIPTS)
      throw new HttpError(
        409,
        "SCRIPT_LIMIT",
        "最多保存20篇讲稿，请先导出并删除不再需要的讲稿。",
      );
    const id = randomUUID(),
      stamp = ctx.now().toISOString();
    db.prepare(
      "INSERT INTO personal_scripts(id,user_id,request_id,request_hash,revision,content_json,created_at,updated_at) VALUES(?,?,?,?,1,?,?,?)",
    ).run(
      id,
      userId,
      requestId,
      fingerprint,
      JSON.stringify(input),
      stamp,
      stamp,
    );
    ctx.audit?.(userId, "script.create", id, { revision: 1 });
    return document(row(userId, id));
  });
  const update = db.transaction((userId, id, revision, value) => {
    const saved = current(userId, id, revision);
    const previous = document(saved);
    // Marks belong to sentences. Those left unchanged keep theirs, the others start again.
    const cleanText = normalize({ ...value, study: emptyStudy() });
    const next =
      cleanText.text === previous.text
        ? normalize(value)
        : normalize({
            ...cleanText,
            study: carryStudy(previous, cleanText.text),
          });
    db.prepare(
      "UPDATE personal_scripts SET content_json=?,revision=revision+1,updated_at=? WHERE id=? AND user_id=?",
    ).run(JSON.stringify(next), ctx.now().toISOString(), id, userId);
    ctx.audit?.(userId, "script.update", id, { revision: revision + 1 });
    return document(row(userId, id));
  });
  const remove = db.transaction((userId, id, revision) => {
    const saved = current(userId, id, revision);
    db.prepare("DELETE FROM personal_scripts WHERE id=? AND user_id=?").run(
      id,
      userId,
    );
    db.prepare(
      "INSERT INTO personal_script_tombstones(user_id,request_id,deleted_at) VALUES(?,?,?)",
    ).run(userId, saved.request_id, ctx.now().toISOString());
    pruneTombstones(userId);
    ctx.audit?.(userId, "script.delete", id, {});
  });
  return { list, create, update, remove };
}

export function initializePersonalScripts(app, ctx) {
  const store = createPersonalScriptStore(ctx);
  const rate = createRateLimiter(ctx);
  const user = (request) => {
    const current = ctx.auth.requireUser(request);
    if (request.headers["x-account-id"] !== current.id)
      throw new HttpError(
        409,
        "ACCOUNT_CHANGED",
        "登录账号已变化，请刷新后重试。",
      );
    return current;
  };
  const ok = (data) => ({ success: true, data });
  app.get("/api/me/scripts", (req) => ok({ items: store.list(user(req).id) }));
  app.post("/api/me/scripts", { bodyLimit: 128 * 1024 }, (req) => {
    const owner = user(req);
    rate(`scripts:create:${owner.id}`, 30, 3600_000);
    const { requestId, ...input } = body(req.body, [
      "title",
      "text",
      "study",
      "requestId",
    ]);
    return ok(store.create(owner.id, input, requestId));
  });
  app.put("/api/me/scripts/:id", { bodyLimit: 128 * 1024 }, (req) => {
    const owner = user(req);
    const { expectedRevision, ...input } = body(req.body, [
      "title",
      "text",
      "study",
      "expectedRevision",
    ]);
    expected(expectedRevision);
    return ok(store.update(owner.id, req.params.id, expectedRevision, input));
  });
  app.delete("/api/me/scripts/:id", (req) => {
    const owner = user(req);
    const { expectedRevision } = body(req.body, ["expectedRevision"]);
    expected(expectedRevision);
    store.remove(owner.id, req.params.id, expectedRevision);
    return ok({ deleted: true });
  });
}
