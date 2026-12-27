import { randomUUID } from "node:crypto";
import { enumValue, fail, integerValue } from "./billing-validation.mjs";

const DAY = 86400000;
const free = Object.freeze({
  planId: "free",
  planName: "免费",
  expiresAt: null,
  snapshotLimit: 1,
  reportExport: false,
  source: "free",
});

export function initializeMemberships(ctx) {
  const { db, now } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS membership_grants (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL, snapshot_limit INTEGER NOT NULL, report_export INTEGER NOT NULL,
    source TEXT NOT NULL CHECK(source IN ('payment','gift')), order_id TEXT UNIQUE,
    days INTEGER NOT NULL, starts_at TEXT NOT NULL, expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL, revoked_at TEXT, reason TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS membership_user_idx ON membership_grants(user_id,revoked_at,expires_at);`);

  const everyonePro = () => {
    const until = ctx.config?.proUntil;
    return until && until > now().toISOString() ? until : null;
  };

  // What the learner may use now. The offer is worked out on reading and never written to
  // membership_grants, so new accounts have it too and everyone's own plan returns afterwards.
  function get(user) {
    const own = granted(user);
    const until = everyonePro();
    if (
      !until ||
      user.status === "deleted" ||
      own.source === "superadmin" ||
      (own.planId === "pro" && own.expiresAt >= until)
    )
      return own;
    const plan = db
      .prepare("SELECT * FROM billing_plans WHERE id = 'pro'")
      .get();
    return {
      planId: plan.id,
      planName: plan.name,
      expiresAt: until,
      snapshotLimit: plan.snapshot_limit,
      reportExport: !!plan.report_export,
      source: "promotion",
    };
  }

  function granted(user) {
    if (user.role === "superadmin")
      return {
        ...free,
        planId: "pro",
        planName: "专业 Pro",
        snapshotLimit: 90,
        reportExport: true,
        source: "superadmin",
      };
    const timestamp = now().toISOString();
    const current = db
      .prepare(
        `SELECT * FROM membership_grants WHERE user_id = ? AND revoked_at IS NULL
      AND starts_at <= ? AND expires_at > ? ORDER BY created_at DESC,rowid DESC LIMIT 1`,
      )
      .get(user.id, timestamp, timestamp);
    if (!current) return { ...free };
    const end = db
      .prepare(
        `SELECT MAX(expires_at) AS expires_at FROM membership_grants
      WHERE user_id = ? AND plan_id = ? AND revoked_at IS NULL AND expires_at > ?`,
      )
      .get(user.id, current.plan_id, timestamp);
    return {
      planId: current.plan_id,
      planName: current.plan_name,
      expiresAt: end.expires_at,
      snapshotLimit: current.snapshot_limit,
      reportExport: !!current.report_export,
      source: current.source,
    };
  }

  function ensureSamePlan(user, planId) {
    const active = granted(user);
    if (active.planId !== "free" && active.planId !== planId)
      fail(
        409,
        "cross_plan_purchase",
        "当前会员尚未到期，跨档调整请联系管理员",
      );
    return active;
  }

  function insert(user, snapshot, days, source, reason, orderId = null) {
    const active = ensureSamePlan(user, snapshot.id);
    const timestamp = now().toISOString();
    const startsAt =
      active.expiresAt && active.expiresAt > timestamp
        ? active.expiresAt
        : timestamp;
    const expiresAt = new Date(
      new Date(startsAt).getTime() + days * DAY,
    ).toISOString();
    db.prepare(
      `INSERT INTO membership_grants(id,user_id,plan_id,plan_name,snapshot_limit,report_export,source,order_id,
      days,starts_at,expires_at,created_at,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      randomUUID(),
      user.id,
      snapshot.id,
      snapshot.name,
      snapshot.snapshotLimit,
      Number(snapshot.reportExport),
      source,
      orderId,
      days,
      startsAt,
      expiresAt,
      timestamp,
      reason,
    );
  }

  function refund(orderId) {
    const grant = db
      .prepare("SELECT * FROM membership_grants WHERE order_id = ?")
      .get(orderId);
    if (!grant || grant.revoked_at) return;
    db.prepare("UPDATE membership_grants SET revoked_at = ? WHERE id = ?").run(
      now().toISOString(),
      grant.id,
    );
    // Rebuild the remaining renewal chain so refunding an earlier payment cannot leave its days in later grants.
    const remaining = db
      .prepare(
        `SELECT * FROM membership_grants WHERE user_id = ? AND plan_id = ?
      AND revoked_at IS NULL ORDER BY created_at,rowid`,
      )
      .all(grant.user_id, grant.plan_id);
    let end = "";
    for (const item of remaining) {
      const start = item.created_at > end ? item.created_at : end;
      end = new Date(new Date(start).getTime() + item.days * DAY).toISOString();
      db.prepare(
        "UPDATE membership_grants SET starts_at = ?, expires_at = ? WHERE id = ?",
      ).run(start, end, item.id);
    }
  }

  function grant(user, planId, days, reason, actorId) {
    enumValue(planId, ["free", "plus", "pro"], "套餐");
    if (planId !== "free") integerValue(days, "会员天数", 1, 3650);
    return db.transaction(() => {
      if (planId === "free") {
        db.prepare(
          "UPDATE membership_grants SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
        ).run(now().toISOString(), user.id);
      } else {
        const active = granted(user);
        if (active.planId !== "free" && active.planId !== planId)
          fail(
            409,
            "cross_plan_grant",
            "跨档赠送前请明确撤销当前会员；撤销会移除剩余权益",
          );
        const plan = db
          .prepare("SELECT * FROM billing_plans WHERE id = ?")
          .get(planId);
        insert(
          user,
          {
            id: plan.id,
            name: plan.name,
            snapshotLimit: plan.snapshot_limit,
            reportExport: !!plan.report_export,
          },
          days,
          "gift",
          reason,
        );
      }
      ctx.audit(
        actorId,
        planId === "free" ? "membership.revoke" : "membership.gift",
        user.id,
        { planId, days, reason },
      );
      return get(user);
    })();
  }
  return { get, insert, refund, grant, ensureSamePlan, everyonePro };
}
