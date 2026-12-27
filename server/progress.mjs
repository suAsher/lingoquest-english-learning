import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";
import { HttpError } from "./errors.mjs";
import {
  parseProgress,
  serializeProgress,
} from "./runtime/progress-validator.mjs";
const MAX_BYTES = 8_000_000;
const SNAPSHOT_BYTES = 20 * 1024 * 1024;
const SIX_HOURS = 6 * 60 * 60 * 1000;
const RECEIPT_LIMIT = 32;
const REQUEST_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const invalid = () =>
  new HttpError(
    400,
    "INVALID_PROGRESS",
    "学习记录或版本无效，请使用有效的学习存档。",
  );
function expected(body) {
  if (
    !body ||
    !Number.isSafeInteger(body.expectedRevision) ||
    body.expectedRevision < 0
  )
    throw invalid();
  return body.expectedRevision;
}
function requestId(value) {
  if (value === undefined) return null;
  if (typeof value !== "string" || !REQUEST_ID.test(value)) throw invalid();
  return value;
}
function normalize(progress) {
  try {
    const json = JSON.stringify(progress);
    if (Buffer.byteLength(json) > MAX_BYTES) throw invalid();
    return serializeProgress(parseProgress(json));
  } catch {
    throw invalid();
  }
}
// v0.27 clients silently omit these fields even when they read the latest
// revision. CAS alone cannot protect a newer record from a full legacy PUT.
function needsExactClient({
  starter,
  vocab,
  listen,
  reader,
  evidence,
  challenge,
  route,
  focus,
  month,
}) {
  return (
    starter !== undefined ||
    evidence !== undefined ||
    challenge !== undefined ||
    route !== undefined ||
    focus !== undefined ||
    month !== undefined ||
    vocab?.bookDue !== undefined ||
    vocab?.bookAs !== undefined ||
    Object.values(vocab?.cards ?? {}).some((card) => card.pending) ||
    Object.values(vocab?.log ?? {}).some((day) => day.k !== undefined) ||
    Object.values(listen?.episodes ?? {}).some(
      (entry) =>
        entry.skipped || entry.favorite || entry.reviews || entry.reviewDays,
    ) ||
    Object.values(reader?.passages ?? {}).some(
      (entry) =>
        entry.choices ||
        entry.readDays ||
        entry.quietDays ||
        entry.pendingAloud,
    )
  );
}
/**
 * Phones update days apart. An app from before 0.31 reads a record, leaves out what it does not
 * know and uploads the rest, so those parts are taken from the stored record instead of lost.
 */
function carryOver(json, stored, knows) {
  const previous = JSON.parse(stored);
  const next = JSON.parse(json);
  let carried = false;
  for (const field of ["evidence", "challenge", "route", "focus", "month"])
    if (!knows.includes(field) && previous[field] && !next[field]) {
      next[field] = previous[field];
      carried = true;
    }
  if (!knows.includes("bookMore") && previous.vocab?.bookMore && next.vocab) {
    const kept = Object.entries(previous.vocab.bookMore).filter(([rank]) =>
      next.vocab.book.includes(Number(rank)),
    );
    if (kept.length) {
      next.vocab.bookMore = Object.fromEntries(kept);
      carried = true;
    }
  }
  // An older app has no such episodes or texts, so it leaves their records out.
  if (!knows.includes("school"))
    for (const [part, list] of [
      ["listen", "episodes"],
      ["listen", "checks"],
      ["reader", "passages"],
      ["evidence", "items"],
    ])
      for (const [id, entry] of Object.entries(previous[part]?.[list] ?? {}))
        if (id.startsWith("school-") && !next[part]?.[list]?.[id]) {
          next[part] = {
            ...(part === "listen" ? { episodes: {} } : {}),
            ...next[part],
          };
          next[part][list] = { ...next[part][list], [id]: entry };
          carried = true;
        }
  if (!carried) return json;
  try {
    return normalize(next);
  } catch {
    // The upload itself is valid. Never refuse it over an old extra.
    return json;
  }
}
function entitlement(ctx, user) {
  const membership = ctx.memberships.get(user);
  return {
    ...membership,
    snapshotLimit: Math.min(
      90,
      Math.max(1, Math.trunc(membership.snapshotLimit)),
    ),
  };
}
export function initializeProgress(app, ctx) {
  const { db } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS cloud_progress(user_id TEXT PRIMARY KEY,revision INTEGER NOT NULL,progress_json TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS progress_receipts(
   user_id TEXT NOT NULL REFERENCES cloud_progress(user_id) ON DELETE CASCADE,
   request_id TEXT NOT NULL,revision INTEGER NOT NULL,digest BLOB NOT NULL,
   PRIMARY KEY(user_id,request_id)
 ) WITHOUT ROWID;
 CREATE TABLE IF NOT EXISTS progress_snapshots(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,compressed BLOB NOT NULL,bytes INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS snapshots_user_date ON progress_snapshots(user_id,created_at DESC);`);
  const row = (userId) =>
    db.prepare("SELECT * FROM cloud_progress WHERE user_id=?").get(userId);
  const receipt = db.prepare(
    "SELECT revision,digest FROM progress_receipts WHERE user_id=? AND request_id=?",
  );
  const representation = (record) =>
    record
      ? {
          revision: record.revision,
          progress: parseProgress(record.progress_json),
          updatedAt: record.updated_at,
        }
      : { revision: 0, progress: null, updatedAt: null };
  const userFor = (req) => {
    const user = ctx.auth.requireUser(req);
    if (req.headers["x-account-id"] !== user.id)
      throw new HttpError(
        409,
        "ACCOUNT_CHANGED",
        "登录账号已变化，请刷新后重试。",
      );
    return user;
  };
  const list = (id, limit = 90) =>
    db
      .prepare(
        "SELECT id,created_at AS createdAt,bytes FROM progress_snapshots WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT ?",
      )
      .all(id, limit);
  function snapshot(user, json, automatic = false) {
    const stamp = ctx.now().toISOString();
    const latest = list(user.id, 1)[0];
    if (
      automatic &&
      latest &&
      Date.parse(stamp) - Date.parse(latest.createdAt) < SIX_HOURS
    )
      return null;
    const compressed = gzipSync(json);
    if (compressed.length > SNAPSHOT_BYTES)
      throw new HttpError(413, "SNAPSHOT_TOO_LARGE", "备份超过账号空间上限。");
    const item = {
      id: randomUUID(),
      createdAt: stamp,
      bytes: compressed.length,
    };
    db.prepare(
      "INSERT INTO progress_snapshots(id,user_id,compressed,bytes,created_at) VALUES(?,?,?,?,?)",
    ).run(item.id, user.id, compressed, item.bytes, stamp);
    const limit = entitlement(ctx, user).snapshotLimit;
    // Expiry never deletes history by itself. Creating a backup prunes oldest first.
    const entries = list(user.id, 1_000_000);
    let remaining = 0;
    for (const [index, entry] of entries.entries()) {
      remaining += entry.bytes;
      if (index >= limit || remaining > SNAPSHOT_BYTES)
        db.prepare(
          "DELETE FROM progress_snapshots WHERE id=? AND user_id=?",
        ).run(entry.id, user.id);
    }
    return item;
  }
  function write(
    user,
    revision,
    json,
    { backupBefore = false, id, exact = false, knows } = {},
  ) {
    const digest = id && createHash("sha256").update(json).digest();
    return db.transaction(() => {
      const current = row(user.id);
      // A replay must never advance the revision, replace later edits or create a snapshot.
      const previous = id && receipt.get(user.id, id);
      if (previous) {
        if (
          previous.revision !== revision + 1 ||
          !previous.digest.equals(digest)
        )
          throw new HttpError(
            409,
            "REQUEST_ID_CONFLICT",
            "请求标识已用于其他学习记录。",
          );
        return representation(current);
      }
      if ((current?.revision ?? 0) !== revision)
        throw new HttpError(
          409,
          "PROGRESS_CONFLICT",
          "云端已有新记录，请先选择要保留的版本。",
        );
      // Explicit snapshot restore already backs up the pre-restore record.
      if (
        !exact &&
        !backupBefore &&
        current &&
        needsExactClient(JSON.parse(current.progress_json))
      )
        throw new HttpError(
          422,
          "PROGRESS_CLIENT_OUTDATED",
          "云端有新版学习记录，本次未同步。请刷新网页或更新小程序后重试。",
        );
      if (knows && current)
        json = carryOver(json, current.progress_json, knows);
      if (backupBefore && current) snapshot(user, current.progress_json);
      const stamp = ctx.now().toISOString();
      db.prepare(
        "INSERT INTO cloud_progress(user_id,revision,progress_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,progress_json=excluded.progress_json,updated_at=excluded.updated_at",
      ).run(user.id, revision + 1, json, stamp);
      if (id) {
        db.prepare(
          "INSERT INTO progress_receipts(user_id,request_id,revision,digest) VALUES(?,?,?,?)",
        ).run(user.id, id, revision + 1, digest);
        db.prepare(
          `DELETE FROM progress_receipts WHERE user_id=? AND request_id IN
           (SELECT request_id FROM progress_receipts WHERE user_id=? ORDER BY revision DESC LIMIT -1 OFFSET ?)`,
        ).run(user.id, user.id, RECEIPT_LIMIT);
      }
      if (!backupBefore) snapshot(user, json, true);
      return representation(row(user.id));
    })();
  }
  const ok = (data) => ({ success: true, data });
  app.get("/api/me/progress", (req) => {
    const user = userFor(req);
    const data = representation(row(user.id));
    if (req.query.sync === "1") data.syncVersion = 1;
    const id = requestId(req.query.requestId);
    if (id) data.requestRevision = receipt.get(user.id, id)?.revision ?? null;
    return ok(data);
  });
  app.put("/api/me/progress", { bodyLimit: MAX_BYTES + 100_000 }, (req) => {
    const user = userFor(req);
    const revision = expected(req.body);
    const id = requestId(req.body.requestId);
    const json = normalize(req.body.progress);
    // A newer client must not silently lose fields to a validator from an older build.
    const exact = req.body.requireExact === true;
    if (exact && !isDeepStrictEqual(req.body.progress, JSON.parse(json)))
      throw new HttpError(
        409,
        "PROGRESS_UNSUPPORTED",
        "云端暂不支持这份完整记录，请更新后重试。",
      );
    const knows = Array.isArray(req.body.knows) ? req.body.knows : [];
    return ok(write(user, revision, json, { id, exact, knows }));
  });
  app.get("/api/me/snapshots", (req) => {
    const user = userFor(req);
    return ok({ items: list(user.id, entitlement(ctx, user).snapshotLimit) });
  });
  app.post("/api/me/snapshots", (req) => {
    const user = userFor(req);
    const current = row(user.id);
    if (!current)
      throw new HttpError(
        404,
        "PROGRESS_NOT_FOUND",
        "尚无云端进度，请先完成一次同步。",
      );
    return ok(db.transaction(() => snapshot(user, current.progress_json))());
  });
  app.post("/api/me/snapshots/:id/restore", (req) => {
    const user = userFor(req);
    const revision = expected(req.body);
    const membership = entitlement(ctx, user);
    if (membership.planId === "free" && user.role !== "superadmin")
      throw new HttpError(
        403,
        "RESTORE_UNAVAILABLE",
        "恢复历史需要 Plus 或 Pro 会员。",
      );
    const visible = list(user.id, membership.snapshotLimit).some(
      (item) => item.id === req.params.id,
    );
    if (!visible)
      throw new HttpError(
        404,
        "SNAPSHOT_NOT_FOUND",
        "找不到可恢复的历史备份。",
      );
    const saved = db
      .prepare(
        "SELECT compressed FROM progress_snapshots WHERE id=? AND user_id=?",
      )
      .get(req.params.id, user.id);
    let json;
    try {
      json = normalize(
        JSON.parse(
          gunzipSync(saved.compressed, { maxOutputLength: MAX_BYTES }).toString(
            "utf8",
          ),
        ),
      );
    } catch {
      throw new HttpError(
        422,
        "SNAPSHOT_INVALID",
        "历史备份无法读取，当前进度未修改。",
      );
    }
    const result = write(user, revision, json, { backupBefore: true });
    ctx.audit(user.id, "progress.restore", req.params.id, {
      revision: result.revision,
    });
    return ok(result);
  });
  app.get("/api/me/report", (req) => {
    const user = userFor(req);
    if (!entitlement(ctx, user).reportExport)
      throw new HttpError(
        403,
        "REPORT_UNAVAILABLE",
        "服务端报告导出需要 Pro 会员。",
      );
    const saved = representation(row(user.id));
    const progress = saved.progress;
    const days = Object.values(progress?.history ?? {});
    return ok({
      generatedAt: ctx.now().toISOString(),
      updatedAt: saved.updatedAt,
      revision: saved.revision,
      name: progress?.name ?? null,
      xp: progress?.xp ?? 0,
      completedLessonCount: progress?.completedLessons.length ?? 0,
      activeDays: days.filter(
        (day) =>
          day.xp > 0 ||
          day.lessons > 0 ||
          day.reviews > 0 ||
          day.activities > 0,
      ).length,
      reviewCount: days.reduce((sum, day) => sum + day.reviews, 0),
      activityCount: days.reduce((sum, day) => sum + day.activities, 0),
      trackedReviewCards: Object.keys(progress?.reviews ?? {}).length,
      history: progress?.history ?? {},
      notice: "统计仅来自已同步的学习记录，不代表英语等级或考试成绩。",
    });
  });
  app.get("/api/admin/users/:id/progress", (req) => {
    const admin = ctx.auth.requireAdmin(req, {
      permission: "users.progress",
    });
    const data = representation(row(req.params.id));
    ctx.audit(admin.id, "progress.read", req.params.id, {
      revision: data.revision,
    });
    return ok(data);
  });
}
