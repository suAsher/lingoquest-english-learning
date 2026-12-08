import { randomUUID } from "node:crypto";
import { initializeMemberships } from "./memberships.mjs";
import { initializeAdmin } from "./admin.mjs";
import {
  bodyOf,
  booleanValue,
  enumValue,
  fail,
  integerValue,
  ok,
  pagination,
  textValue,
} from "./billing-validation.mjs";

const orderStatuses = [
  "pending",
  "submitted",
  "paid",
  "rejected",
  "cancelled",
  "refunded",
];
const planDto = (p) => ({
  id: p.id,
  name: p.name,
  monthlyPriceCents: p.monthly_price_cents,
  yearlyPriceCents: p.yearly_price_cents,
  snapshotLimit: p.snapshot_limit,
  reportExport: !!p.report_export,
  active: !!p.active,
});
const orderDto = (o, admin = false) => ({
  id: o.id,
  planId: o.plan_id,
  planName: o.plan_name,
  term: o.term,
  amountCents: o.amount_cents,
  status: o.status,
  createdAt: o.created_at,
  expiresAt: o.expires_at,
  payerName: o.payer_name,
  reference: o.reference,
  reviewNote: o.review_note,
  ...(admin
    ? {
        userId: o.user_id,
        userEmail: o.user_email,
        receiptReference: o.receipt_reference,
        paidAt: o.paid_at,
        refundReference: o.refund_reference,
      }
    : {}),
});

function schema(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS billing_plans (
    id TEXT PRIMARY KEY,name TEXT NOT NULL,monthly_price_cents INTEGER NOT NULL,yearly_price_cents INTEGER NOT NULL,
    snapshot_limit INTEGER NOT NULL,report_export INTEGER NOT NULL,active INTEGER NOT NULL DEFAULT 1
  ); CREATE TABLE IF NOT EXISTS billing_payment_settings (
    id INTEGER PRIMARY KEY CHECK(id = 1),enabled INTEGER NOT NULL DEFAULT 0,instructions TEXT NOT NULL DEFAULT '',support_text TEXT NOT NULL DEFAULT ''
  ); INSERT OR IGNORE INTO billing_payment_settings(id) VALUES(1);
  CREATE TABLE IF NOT EXISTS billing_orders (
    id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),plan_id TEXT NOT NULL,plan_name TEXT NOT NULL,
    term TEXT NOT NULL CHECK(term IN ('month','year')),amount_cents INTEGER NOT NULL,
    snapshot_limit INTEGER NOT NULL,report_export INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('pending','submitted','paid','rejected','cancelled','refunded')),
    idempotency_key TEXT NOT NULL,created_at TEXT NOT NULL,expires_at TEXT NOT NULL,payer_name TEXT,reference TEXT,
    review_note TEXT,receipt_reference TEXT UNIQUE,paid_at TEXT,refund_reference TEXT UNIQUE,refunded_at TEXT,
    UNIQUE(user_id,idempotency_key)
  ); CREATE INDEX IF NOT EXISTS billing_orders_user_idx ON billing_orders(user_id,created_at);
  CREATE INDEX IF NOT EXISTS billing_orders_status_idx ON billing_orders(status,created_at);`);
  const add = db.prepare(
    "INSERT OR IGNORE INTO billing_plans VALUES(?,?,?,?,?,?,1)",
  );
  add.run("free", "免费", 0, 0, 1, 0);
  add.run("plus", "进阶 Plus", 990, 9900, 30, 0);
  add.run("pro", "专业 Pro", 1990, 19900, 90, 1);
}

export function initializeBilling(app, ctx) {
  schema(ctx.db);
  const memberships = initializeMemberships(ctx);
  const billingCtx = { ...ctx, memberships };
  initializeCatalog(app, billingCtx);
  initializeOrders(app, billingCtx);
  initializeOrderReview(app, billingCtx);
  initializeAdmin(app, billingCtx);
  return memberships;
}

function initializeCatalog(app, ctx) {
  const { db, auth, audit } = ctx;
  const settings = () => {
    const row = db
      .prepare("SELECT * FROM billing_payment_settings WHERE id=1")
      .get();
    return {
      enabled: !!row.enabled,
      instructions: row.instructions,
      supportText: row.support_text,
    };
  };
  app.get("/api/plans", async (req) => {
    const includeInactive = req.query.includeInactive === "true";
    if (includeInactive) auth.requireAdmin(req, { permission: "plans.read" });
    return ok({
      items: db
        .prepare(
          `SELECT * FROM billing_plans ${includeInactive ? "" : "WHERE active=1"} ORDER BY snapshot_limit`,
        )
        .all()
        .map(planDto),
    });
  });
  app.get("/api/me/membership", async (req) =>
    ok(ctx.memberships.get(auth.requireUser(req))),
  );
  app.get("/api/payment-instructions", async () => {
    const value = settings();
    return ok(value.enabled ? value : { ...value, instructions: "" });
  });
  app.get("/api/admin/settings/payments", async (req) => {
    auth.requireAdmin(req, { permission: "settings.read" });
    return ok(settings());
  });
  app.put("/api/admin/settings/payments", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "settings.manage",
    });
    const body = bodyOf(req, [
      "enabled",
      "instructions",
      "supportText",
      "reason",
    ]);
    const reason = textValue(body.reason, "原因");
    const enabled = booleanValue(body.enabled, "启用状态");
    const instructions = textValue(
      body.instructions,
      "收款说明",
      4000,
      enabled ? 1 : 0,
    );
    const supportText = textValue(
      body.supportText,
      "联系渠道",
      1000,
      enabled ? 1 : 0,
    );
    db.transaction(() => {
      db.prepare(
        "UPDATE billing_payment_settings SET enabled=?,instructions=?,support_text=? WHERE id=1",
      ).run(Number(enabled), instructions, supportText);
      audit(actor.id, "payment.settings", null, { enabled, reason });
    })();
    return ok(settings());
  });
  app.patch("/api/admin/plans/:id", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "plans.manage",
    });
    const body = bodyOf(req, [
      "name",
      "monthlyPriceCents",
      "yearlyPriceCents",
      "active",
      "reason",
    ]);
    const reason = textValue(body.reason, "原因");
    const plan = db
      .prepare("SELECT * FROM billing_plans WHERE id=?")
      .get(req.params.id);
    if (!plan) fail(404, "plan_not_found", "套餐不存在");
    const updated = {
      ...plan,
      name:
        body.name === undefined
          ? plan.name
          : textValue(body.name, "套餐名", 80),
      monthly_price_cents:
        body.monthlyPriceCents === undefined
          ? plan.monthly_price_cents
          : integerValue(
              body.monthlyPriceCents,
              "月价格",
              plan.id === "free" ? 0 : 1,
              plan.id === "free" ? 0 : 10000000,
            ),
      yearly_price_cents:
        body.yearlyPriceCents === undefined
          ? plan.yearly_price_cents
          : integerValue(
              body.yearlyPriceCents,
              "年价格",
              plan.id === "free" ? 0 : 1,
              plan.id === "free" ? 0 : 10000000,
            ),
      active:
        body.active === undefined
          ? plan.active
          : Number(booleanValue(body.active, "上架状态")),
    };
    if (plan.id === "free" && !updated.active)
      fail(400, "free_plan_required", "免费方案必须保留");
    db.transaction(() => {
      db.prepare(
        "UPDATE billing_plans SET name=?,monthly_price_cents=?,yearly_price_cents=?,active=? WHERE id=?",
      ).run(
        updated.name,
        updated.monthly_price_cents,
        updated.yearly_price_cents,
        updated.active,
        plan.id,
      );
      audit(actor.id, "plan.update", plan.id, { ...planDto(updated), reason });
    })();
    return ok(planDto(updated));
  });
}

function lookupOrder(db, id, userId) {
  const order = userId
    ? db
        .prepare("SELECT * FROM billing_orders WHERE id=? AND user_id=?")
        .get(id, userId)
    : db.prepare("SELECT * FROM billing_orders WHERE id=?").get(id);
  if (!order) fail(404, "order_not_found", "订单不存在");
  return order;
}

function assertPending(order, ctx) {
  if (!["pending", "submitted"].includes(order.status))
    fail(409, "order_state", "订单状态不允许此操作");
  if (order.expires_at <= ctx.now().toISOString())
    fail(409, "order_expired", "订单已超时，请重新创建订单");
}

function initializeOrders(app, ctx) {
  const { db, auth, now, memberships } = ctx;
  app.post("/api/orders", async (req) => {
    const user = auth.requireUser(req);
    const body = bodyOf(req, ["planId", "term", "idempotencyKey"]);
    const planId = enumValue(body.planId, ["plus", "pro"], "套餐");
    const term = enumValue(body.term, ["month", "year"], "期限");
    const key = textValue(body.idempotencyKey, "请求标识", 128, 8);
    return ok(
      db.transaction(() => {
        const previous = db
          .prepare(
            "SELECT * FROM billing_orders WHERE user_id=? AND idempotency_key=?",
          )
          .get(user.id, key);
        if (previous) {
          if (previous.plan_id !== planId || previous.term !== term)
            fail(409, "idempotency_conflict", "请求标识已用于另一订单");
          return orderDto(previous);
        }
        if (
          !db
            .prepare("SELECT enabled FROM billing_payment_settings WHERE id=1")
            .get().enabled
        )
          fail(503, "payments_unavailable", "人工收款尚未启用");
        const plan = db
          .prepare("SELECT * FROM billing_plans WHERE id=? AND active=1")
          .get(planId);
        if (!plan) fail(400, "plan_unavailable", "套餐暂未上架");
        memberships.ensureSamePlan(user, planId);
        const timestamp = now().toISOString();
        const count = db
          .prepare(
            `SELECT COUNT(*) AS n FROM billing_orders WHERE user_id=? AND status IN ('pending','submitted') AND expires_at>?`,
          )
          .get(user.id, timestamp);
        if (count.n >= 5) fail(429, "too_many_orders", "请先处理现有订单");
        const id = randomUUID();
        db.prepare(
          `INSERT INTO billing_orders(id,user_id,plan_id,plan_name,term,amount_cents,snapshot_limit,report_export,status,idempotency_key,created_at,expires_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(
          id,
          user.id,
          plan.id,
          plan.name,
          term,
          term === "month" ? plan.monthly_price_cents : plan.yearly_price_cents,
          plan.snapshot_limit,
          plan.report_export,
          "pending",
          key,
          timestamp,
          new Date(now().getTime() + 48 * 3600000).toISOString(),
        );
        return orderDto(lookupOrder(db, id));
      })(),
    );
  });
  app.get("/api/orders", async (req) => {
    const user = auth.requireUser(req);
    const { page, limit, offset } = pagination(req.query);
    return ok({
      items: db
        .prepare(
          "SELECT * FROM billing_orders WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?",
        )
        .all(user.id, limit, offset)
        .map((o) => orderDto(o)),
      total: db
        .prepare("SELECT COUNT(*) AS n FROM billing_orders WHERE user_id=?")
        .get(user.id).n,
      page,
      limit,
    });
  });
  app.post("/api/orders/:id/submit", async (req) => {
    const user = auth.requireUser(req);
    const body = bodyOf(req, ["payerName", "reference"]);
    const payer = textValue(body.payerName, "付款人", 100);
    const reference = textValue(body.reference, "付款说明", 300);
    const order = lookupOrder(db, req.params.id, user.id);
    assertPending(order, ctx);
    db.prepare(
      `UPDATE billing_orders SET status='submitted',payer_name=?,reference=? WHERE id=?`,
    ).run(payer, reference, order.id);
    return ok(orderDto(lookupOrder(db, order.id)));
  });
  app.post("/api/orders/:id/cancel", async (req) => {
    const user = auth.requireUser(req);
    bodyOf(req, []);
    const order = lookupOrder(db, req.params.id, user.id);
    if (!["pending", "cancelled"].includes(order.status))
      fail(409, "order_state", "已提交核款的订单请联系管理员处理");
    db.prepare(`UPDATE billing_orders SET status='cancelled' WHERE id=?`).run(
      order.id,
    );
    return ok(orderDto(lookupOrder(db, order.id)));
  });
}

function initializeOrderReview(app, ctx) {
  const { db, auth, now, audit, memberships } = ctx;
  app.get("/api/admin/orders", async (req) => {
    auth.requireAdmin(req, { permission: "orders.read" });
    const { page, limit, offset } = pagination(req.query);
    const status = req.query.status
      ? enumValue(req.query.status, orderStatuses, "状态")
      : null;
    const where = status ? "WHERE o.status=?" : "";
    const params = status ? [status] : [];
    const items = db
      .prepare(
        `SELECT o.*,COALESCE(u.username,u.email) AS user_email FROM billing_orders o JOIN users u ON u.id=o.user_id ${where}
      ORDER BY o.created_at DESC,o.rowid DESC LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);
    return ok({
      items: items.map((o) => orderDto(o, true)),
      total: db
        .prepare(`SELECT count(*) AS n FROM billing_orders o ${where}`)
        .get(...params).n,
      page,
      limit,
    });
  });
  app.post("/api/admin/orders/:id/approve", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "orders.manage",
    });
    const body = bodyOf(req, ["amountCents", "receiptReference", "reason"]);
    const amount = integerValue(body.amountCents, "实际到账金额", 1, 10000000);
    const receipt = textValue(body.receiptReference, "收款流水号", 150);
    const reason = textValue(body.reason, "核款说明");
    return ok(
      db.transaction(() => {
        const order = lookupOrder(db, req.params.id);
        if (amount !== order.amount_cents)
          fail(400, "amount_mismatch", "实际到账金额必须与订单金额一致");
        if (order.status === "paid") {
          if (order.receipt_reference !== receipt)
            fail(409, "receipt_conflict", "订单已由其他流水完成核款");
          return orderDto(order, true);
        }
        // The expiry limits user submission; an already-submitted transfer must remain reconcilable later.
        if (order.status !== "submitted")
          fail(409, "order_not_submitted", "用户尚未提交核款申请");
        if (
          db
            .prepare("SELECT id FROM billing_orders WHERE receipt_reference=?")
            .get(receipt)
        )
          fail(409, "receipt_used", "此收款流水已用于其他订单");
        const user = db
          .prepare("SELECT * FROM users WHERE id=?")
          .get(order.user_id);
        if (user.status !== "active")
          fail(409, "user_inactive", "用户当前不可接收会员权益");
        memberships.insert(
          user,
          {
            id: order.plan_id,
            name: order.plan_name,
            snapshotLimit: order.snapshot_limit,
            reportExport: !!order.report_export,
          },
          order.term === "month" ? 30 : 365,
          "payment",
          reason,
          order.id,
        );
        db.prepare(
          `UPDATE billing_orders SET status='paid',receipt_reference=?,paid_at=?,review_note=? WHERE id=?`,
        ).run(receipt, now().toISOString(), reason, order.id);
        audit(actor.id, "order.approve", order.id, {
          amountCents: amount,
          receiptReference: receipt,
          reason,
        });
        return orderDto(lookupOrder(db, order.id), true);
      })(),
    );
  });
  app.post("/api/admin/orders/:id/reject", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "orders.manage",
    });
    const reason = textValue(bodyOf(req, ["reason"]).reason, "拒绝原因");
    return ok(
      db.transaction(() => {
        const order = lookupOrder(db, req.params.id);
        if (!["pending", "submitted"].includes(order.status))
          fail(409, "order_state", "订单状态不允许拒绝");
        db.prepare(
          `UPDATE billing_orders SET status='rejected',review_note=? WHERE id=?`,
        ).run(reason, order.id);
        audit(actor.id, "order.reject", order.id, { reason });
        return orderDto(lookupOrder(db, order.id), true);
      })(),
    );
  });
  app.post("/api/admin/orders/:id/refund", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "orders.manage",
    });
    const body = bodyOf(req, ["reason", "refundReference"]);
    const reason = textValue(body.reason, "退款原因");
    const reference = textValue(
      body.refundReference,
      "已完成线下退款流水",
      150,
    );
    return ok(
      db.transaction(() => {
        const order = lookupOrder(db, req.params.id);
        if (order.status === "refunded" && order.refund_reference === reference)
          return orderDto(order, true);
        if (order.status !== "paid")
          fail(409, "order_state", "仅已核款订单可记录退款");
        if (
          db
            .prepare("SELECT id FROM billing_orders WHERE refund_reference=?")
            .get(reference)
        )
          fail(409, "refund_reference_used", "退款流水已使用");
        memberships.refund(order.id);
        db.prepare(
          `UPDATE billing_orders SET status='refunded',refund_reference=?,refunded_at=?,review_note=? WHERE id=?`,
        ).run(reference, now().toISOString(), reason, order.id);
        audit(actor.id, "order.refund_recorded", order.id, {
          refundReference: reference,
          amountCents: order.amount_cents,
          reason,
        });
        return orderDto(lookupOrder(db, order.id), true);
      })(),
    );
  });
}
