import { randomUUID } from "node:crypto";
import {
  bodyOf,
  enumValue,
  fail,
  ok,
  pagination,
  textValue,
} from "./billing-validation.mjs";
import { createRateLimiter, deviceLabel } from "./session.mjs";

const KINDS = ["bug", "content", "idea", "other"];
const STATUSES = ["new", "doing", "done", "later"];
const DAY = 86_400_000;
const MAX_ITEMS = 200;
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** "iPhone · Safari" says too little to reproduce a problem, so add the system and WeChat versions. */
export function clientLabel(agent, client) {
  const ua = String(agent ?? "");
  const system =
    /(?:iPhone OS|CPU OS) (\d+(?:_\d+)*)/.exec(ua)?.[1]?.replaceAll("_", ".") ??
    /Android (\d+(?:\.\d+)*)/.exec(ua)?.[1];
  const phone = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : "";
  const wechat = /MicroMessenger\/(\d+(?:\.\d+)*)/.exec(ua)?.[1];
  return [
    client === "miniprogram" ? "微信小程序" : deviceLabel(ua),
    phone && system ? `${phone} ${system}` : "",
    wechat ? `微信 ${wechat}` : "",
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 120);
}

export function initializeFeedback(app, ctx) {
  const { db, auth, now, audit } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, request_id TEXT NOT NULL,
    kind TEXT NOT NULL, body TEXT NOT NULL, place TEXT NOT NULL, version TEXT NOT NULL, client TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '', unread INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(user_id,request_id)
  ); CREATE INDEX IF NOT EXISTS feedback_status_idx ON feedback(status,created_at);`);
  const rate = createRateLimiter(ctx);
  const owner = (req) => {
    const user = auth.requireUser(req);
    if (req.headers["x-account-id"] !== user.id)
      fail(409, "ACCOUNT_CHANGED", "登录账号已变化，请刷新后重试。");
    return user;
  };
  const dto = (row) => ({
    id: row.id,
    kind: row.kind,
    text: row.body,
    where: row.place,
    status: row.status,
    reply: row.reply,
    unread: Boolean(row.unread),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });

  app.get("/api/me/feedback", (req) => {
    const items = db
      .prepare(
        "SELECT * FROM feedback WHERE user_id=? ORDER BY created_at DESC,rowid DESC",
      )
      .all(owner(req).id)
      .map(dto);
    return ok({ items, unread: items.filter((item) => item.unread).length });
  });
  app.post("/api/me/feedback", (req) => {
    const user = owner(req);
    const body = bodyOf(req, ["requestId", "kind", "text", "where", "version"]);
    if (typeof body.requestId !== "string" || !UUID.test(body.requestId))
      fail(400, "invalid_input", "提交编号无效");
    const kind = enumValue(body.kind, KINDS, "反馈类型");
    const text = textValue(body.text, "反馈内容", 500);
    const place = textValue(body.where ?? "", "反馈位置", 120, 0);
    const version = textValue(body.version ?? "", "应用版本", 20, 0);
    const find = () =>
      db
        .prepare("SELECT * FROM feedback WHERE user_id=? AND request_id=?")
        .get(user.id, body.requestId);
    // A retry after a lost answer must not file the same thing twice.
    const sent = find();
    if (sent) return ok(dto(sent));
    if (
      db
        .prepare("SELECT count(*) AS n FROM feedback WHERE user_id=?")
        .get(user.id).n >= MAX_ITEMS
    )
      fail(409, "FEEDBACK_LIMIT", "反馈已经很多了，请先删除不需要的几条。");
    rate(`feedback:${user.id}`, 20, DAY);
    const stamp = now().toISOString();
    db.prepare(
      `INSERT INTO feedback(id,user_id,request_id,kind,body,place,version,client,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      randomUUID(),
      user.id,
      body.requestId,
      kind,
      text,
      place,
      version,
      clientLabel(req.headers["user-agent"], req.lingoquestClient),
      stamp,
      stamp,
    );
    return ok(dto(find()));
  });
  app.post("/api/me/feedback/seen", (req) => {
    db.prepare("UPDATE feedback SET unread=0 WHERE user_id=?").run(
      owner(req).id,
    );
    return ok({ unread: 0 });
  });
  app.delete("/api/me/feedback/:id", (req) => {
    const result = db
      .prepare("DELETE FROM feedback WHERE id=? AND user_id=?")
      .run(req.params.id, owner(req).id);
    if (!result.changes)
      fail(404, "FEEDBACK_NOT_FOUND", "这条反馈不存在或已删除。");
    return ok({ deleted: true });
  });

  const adminDto = (row) => ({
    ...dto(row),
    version: row.version,
    client: row.client,
    user: { id: row.user_id, name: row.user_name, account: row.account },
  });
  const adminRows = `SELECT f.*,u.name AS user_name,COALESCE(u.username,u.email) AS account
    FROM feedback f JOIN users u ON u.id=f.user_id`;
  app.get("/api/admin/feedback", (req) => {
    auth.requireAdmin(req, { permission: "feedback.manage" });
    const { page, limit, offset } = pagination(req.query);
    const status = req.query.status
      ? enumValue(req.query.status, STATUSES, "状态")
      : "";
    const where = status ? "WHERE f.status=?" : "";
    const values = status ? [status] : [];
    return ok({
      items: db
        .prepare(
          `${adminRows} ${where} ORDER BY f.status='new' DESC,f.created_at DESC,f.rowid DESC LIMIT ? OFFSET ?`,
        )
        .all(...values, limit, offset)
        .map(adminDto),
      total: db
        .prepare(`SELECT count(*) AS n FROM feedback f ${where}`)
        .get(...values).n,
      waiting: db
        .prepare("SELECT count(*) AS n FROM feedback WHERE status='new'")
        .get().n,
      page,
      limit,
    });
  });
  app.patch("/api/admin/feedback/:id", (req) => {
    const actor = auth.requireAdmin(req, { permission: "feedback.manage" });
    const body = bodyOf(req, ["status", "reply"]);
    const status = enumValue(body.status, STATUSES, "状态");
    const reply = textValue(body.reply ?? "", "回复", 300, 0);
    const saved = db
      .prepare("SELECT * FROM feedback WHERE id=?")
      .get(req.params.id);
    if (!saved) fail(404, "FEEDBACK_NOT_FOUND", "这条反馈已被用户删除。");
    const changed = saved.status !== status || saved.reply !== reply;
    db.transaction(() => {
      if (!changed) return;
      db.prepare(
        "UPDATE feedback SET status=?,reply=?,unread=1,updated_at=? WHERE id=?",
      ).run(status, reply, now().toISOString(), saved.id);
      // The log says who handled it, not what the learner wrote.
      audit(actor.id, "feedback.update", saved.user_id, { status });
    })();
    return ok(adminDto(db.prepare(`${adminRows} WHERE f.id=?`).get(saved.id)));
  });
}
