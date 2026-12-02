import { randomUUID } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { HttpError } from "./errors.mjs";
import {
  parseProgress,
  serializeProgress,
} from "./runtime/progress-validator.mjs";
const MAX_BYTES = 8_000_000;
const SNAPSHOT_BYTES = 20 * 1024 * 1024;
const SIX_HOURS = 6 * 60 * 60 * 1000;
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
function normalize(progress) {
  try {
    const json = JSON.stringify(progress);
    if (Buffer.byteLength(json) > MAX_BYTES) throw invalid();
    return serializeProgress(parseProgress(json));
  } catch {
    throw invalid();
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
 CREATE TABLE IF NOT EXISTS progress_snapshots(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,compressed BLOB NOT NULL,bytes INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS snapshots_user_date ON progress_snapshots(user_id,created_at DESC);`);
  const row = (userId) =>
    db.prepare("SELECT * FROM cloud_progress WHERE user_id=?").get(userId);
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
  function write(user, revision, json, { backupBefore = false } = {}) {
    return db.transaction(() => {
      const current = row(user.id);
      if ((current?.revision ?? 0) !== revision)
        throw new HttpError(
          409,
          "PROGRESS_CONFLICT",
          "云端已有新记录，请先选择要保留的版本。",
        );
      if (backupBefore && current) snapshot(user, current.progress_json);
      const stamp = ctx.now().toISOString();
      db.prepare(
        "INSERT INTO cloud_progress(user_id,revision,progress_json,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET revision=excluded.revision,progress_json=excluded.progress_json,updated_at=excluded.updated_at",
      ).run(user.id, revision + 1, json, stamp);
      if (!backupBefore) snapshot(user, json, true);
      return representation(row(user.id));
    })();
  }
  const ok = (data) => ({ success: true, data });
  app.get("/api/me/progress", (req) =>
    ok(representation(row(userFor(req).id))),
  );
  app.put("/api/me/progress", { bodyLimit: MAX_BYTES + 100_000 }, (req) => {
    const user = userFor(req);
    const revision = expected(req.body);
    return ok(write(user, revision, normalize(req.body.progress)));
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
