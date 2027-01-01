import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { ROLES as roles } from "./permissions.mjs";
import {
  addDays,
  parseProgress,
  usageOf,
} from "./runtime/progress-validator.mjs";
import {
  bodyOf,
  enumValue,
  fail,
  ok,
  pagination,
  textValue,
  userTarget,
} from "./billing-validation.mjs";
import { REVIEWER } from "./wechat.mjs";

function cancelChallenges(db, userId) {
  if (
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='mail_outbox'",
      )
      .get()
  ) {
    db.prepare(
      `UPDATE mail_outbox SET status='cancelled',encrypted_payload=NULL
      WHERE challenge_id IN (SELECT id FROM challenges WHERE user_id=?)`,
    ).run(userId);
  }
  db.prepare("DELETE FROM challenges WHERE user_id=?").run(userId);
}

/** WeChat alone is enough to sign in, so an account without a password can still be in use. */
const canSignIn = (db, user) =>
  Boolean(user.password_hash) ||
  Boolean(
    db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='wechat_identities'",
      )
      .get() &&
    db.prepare("SELECT 1 FROM wechat_identities WHERE user_id=?").get(user.id),
  );
function protectUser(ctx, actor, target, nextRole, nextStatus) {
  const damaging = nextRole !== target.role || nextStatus !== "active";
  if (target.id === actor.id && damaging)
    fail(409, "self_protected", "不能修改自己的角色或禁用自己的账号");
  if (
    target.role === "superadmin" &&
    (nextRole !== "superadmin" || nextStatus !== "active") &&
    target.status === "active"
  ) {
    const count = ctx.db
      .prepare(
        `SELECT count(*) AS n FROM users WHERE role='superadmin' AND status='active'`,
      )
      .get().n;
    if (count <= 1) fail(409, "last_superadmin", "不能移除最后一位超级管理员");
  }
  if (actor.role !== "superadmin" && nextRole !== "user")
    fail(403, "role_forbidden", "仅超级管理员可分配管理员角色");
}

/** The server's last self-check (deploy/docker/healthcheck.sh), or null when it has not run. */
function readHealth() {
  try {
    const value = JSON.parse(
      readFileSync("/var/lib/lingoquest/health-status.json", "utf8"),
    );
    return {
      checkedAt: String(value.checkedAt),
      ok: value.ok === true,
      problems: String(value.problems ?? ""),
    };
  } catch {
    return null;
  }
}

const modified = (path) => {
  try {
    return statSync(path).mtime.toISOString();
  } catch {
    return null;
  }
};
/** When the accounts were last copied, on this server and away from it. */
function readBackups(database) {
  const folder = dirname(database);
  let files = [];
  try {
    files = readdirSync(join(folder, "backups"));
  } catch {
    // No backup has run yet, or this is a test database.
  }
  const local = files
    .filter((name) => /^accounts-.*\.sqlite$/.test(name))
    .map((name) => modified(join(folder, "backups", name)))
    .filter(Boolean)
    .sort();
  return {
    local: local.at(-1) ?? null,
    offsite: modified(join(folder, "offsite-last-ok")),
  };
}

export function initializeAdmin(app, ctx) {
  registerUserReads(app, ctx);
  registerUserCreation(app, ctx);
  registerUserChanges(app, ctx);
  registerUserActions(app, ctx);
}

/** Learners' days are local days, and the site is used in China. */
const dayOf = (date) =>
  new Date(date.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);

const hasTable = (db, name) =>
  Boolean(
    db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?")
      .get(name),
  );
/** Which accounts the list shows. `last` is the latest day of practice, or null. */
const SHOWN = {
  all: (user) => user.status !== "deleted",
  week: (user, last, today) => last && last > addDays(today, -7),
  away: (user, last, today) =>
    user.status === "active" && last && last <= addDays(today, -7),
  never: (user, last) => user.status === "active" && !last,
  pending: (user) => user.status === "pending",
  disabled: (user) => user.status === "disabled",
  deleted: (user) => user.status === "deleted",
  people: (user, last, today, reviewer) =>
    user.status !== "deleted" && !reviewer,
};
/** What the log is filtered by: the owner's own work, or people's sign-ins. */
const AUDITED = {
  manage: [
    "user",
    "membership",
    "order",
    "plan",
    "payment",
    "feedback",
    "progress",
  ],
  account: ["auth"],
};

function registerUserReads(app, ctx) {
  const { db, auth, memberships } = ctx;
  const usage = (json, span) => {
    try {
      return usageOf(parseProgress(json), dayOf(ctx.now()), span);
    } catch {
      // A record this version cannot read is no reason to hide the list.
      return null;
    }
  };
  /** Who practised on which day, from the records people have uploaded. */
  function activity() {
    const today = dayOf(ctx.now());
    const rows = db
      .prepare(
        "SELECT p.progress_json AS json FROM cloud_progress p JOIN users u ON u.id=p.user_id WHERE u.status='active' AND u.role!='superadmin'",
      )
      .all();
    const list = rows
      .map(({ json }) => usage(json))
      .filter((item) => item?.last);
    // The owner's own account is for running the site, so it is not one of the learners.
    const joined = db
      .prepare(
        "SELECT created_at AS at FROM users WHERE status!='deleted' AND role!='superadmin'",
      )
      .all()
      .map(({ at }) => dayOf(new Date(at)));
    const using = (key) => list.filter((item) => item[key] > 0).length;
    const since = (days) =>
      list.filter(({ last }) => last > addDays(today, -days)).length;
    return {
      learners: list.length,
      today: since(1),
      week: since(7),
      month: since(30),
      joined: joined.filter((day) => day > addDays(today, -7)).length,
      using: {
        words: using("words"),
        episodes: using("episodes"),
        texts: using("texts"),
        questions: using("questions"),
      },
      days: Array.from({ length: 14 }, (_, index) => {
        const day = addDays(today, index - 13);
        return {
          day,
          count: list.filter(({ recent }) => recent.includes(day)).length,
          joined: joined.filter((item) => item === day).length,
        };
      }),
    };
  }
  /** The same records as the overview, told as thirty days, a funnel and who came when. */
  function dashboard() {
    const SPAN = 30;
    const today = dayOf(ctx.now());
    const ago = (days) => addDays(today, -days);
    const users = db
      .prepare(
        "SELECT id,name,COALESCE(username,email) AS account,created_at AS at FROM users WHERE status!='deleted' AND role!='superadmin'",
      )
      .all()
      .map((user) => ({ ...user, joined: dayOf(new Date(user.at)) }));
    const known = new Map(users.map((user) => [user.id, user]));
    const saved = db
      .prepare(
        "SELECT user_id AS id,progress_json AS json,updated_at AS at FROM cloud_progress",
      )
      .all()
      .filter(({ id }) => known.has(id));
    const people = saved
      .map(({ id, json }) => ({ ...known.get(id), usage: usage(json, SPAN) }))
      .filter((person) => person.usage?.last);
    const between = (from, to) =>
      people.filter(({ usage: { recent } }) =>
        recent.some((day) => day >= from && day <= to),
      ).length;
    const joined = (from, to) =>
      users.filter((user) => user.joined >= from && user.joined <= to).length;
    const sum = (key) =>
      people.reduce((total, person) => total + person.usage[key], 0);
    const using = (key) =>
      people.filter((person) => person.usage[key] > 0).length;
    const events = db
      .prepare(
        "SELECT actor_id AS id,action,created_at AS at FROM audit_events WHERE action IN ('auth.register','auth.register_wechat','auth.wechat_login') ORDER BY created_at DESC,rowid DESC LIMIT 60",
      )
      .all()
      .map(({ id, action, at }) => ({
        id,
        at,
        kind: action === "auth.wechat_login" ? "login" : "join",
      }));
    const feed = [
      ...events,
      ...saved.map(({ id, at }) => ({ id, at, kind: "sync" })),
      ...(hasTable(db, "feedback")
        ? db
            .prepare(
              "SELECT user_id AS id,created_at AS at,'feedback' AS kind FROM feedback ORDER BY created_at DESC LIMIT 10",
            )
            .all()
        : []),
    ]
      .filter(({ id }) => known.has(id))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 7)
      .map(({ id, at, kind }) => ({
        at,
        kind,
        name: known.get(id).name,
        account: known.get(id).account,
      }));
    return {
      today,
      users: users.length,
      practised: {
        today: between(today, today),
        week: between(ago(6), today),
        before: between(ago(13), ago(7)),
      },
      joined: { week: joined(ago(6), today), before: joined(ago(13), ago(7)) },
      totals: {
        days: sum("days"),
        words: sum("words"),
        episodes: sum("episodes"),
        texts: sum("texts"),
        questions: sum("questions"),
      },
      funnel: {
        joined: users.length,
        practised: people.length,
        returned: people.filter((person) => person.usage.days > 1).length,
        week: between(ago(6), today),
      },
      using: {
        words: using("words"),
        episodes: using("episodes"),
        texts: using("texts"),
        questions: using("questions"),
      },
      days: Array.from({ length: SPAN }, (_, index) => {
        const day = ago(SPAN - 1 - index);
        return {
          day,
          count: between(day, day),
          joined: joined(day, day),
        };
      }),
      people: people
        .sort(
          (a, b) =>
            b.usage.last.localeCompare(a.usage.last) ||
            b.usage.days - a.usage.days,
        )
        .slice(0, 10)
        .map(({ name, account, usage: { days, recent } }) => ({
          name,
          account,
          days,
          recent,
        })),
      feed,
    };
  }
  const system = () => ({
    systemHealth: readHealth(),
    backups: readBackups(ctx.config?.database ?? ":memory:"),
    version: ctx.version ?? null,
    proUntil: memberships.everyonePro(),
    // Usage this calendar month, so the owner can watch the bill.
    ai: monthly(
      "roleplay_totals",
      "tokens",
      ctx.config?.roleplay?.monthlyTokens,
    ),
    speech: monthly(
      "pronunciation_totals",
      "seconds",
      ctx.config?.pronunciation?.monthlySeconds,
    ),
  });
  app.get("/api/admin/dashboard", async (req) => {
    auth.requireAdmin(req, { permission: "overview.read" });
    return ok({ ...dashboard(), ...system() });
  });
  const monthly = (table, column, limit) => ({
    used: hasTable(db, table)
      ? (db
          .prepare(`SELECT ${column} AS n FROM ${table} WHERE month=?`)
          .get(ctx.now().toISOString().slice(0, 7))?.n ?? 0)
      : 0,
    limit: limit ?? null,
  });
  app.get("/api/admin/users", async (req) => {
    auth.requireAdmin(req, { permission: "users.read" });
    const { page, limit, offset } = pagination(req.query);
    const query =
      req.query.q === undefined ? "" : textValue(req.query.q, "搜索", 200, 0);
    const show = enumValue(
      req.query.show || "all",
      Object.keys(SHOWN),
      "用户范围",
    );
    const sort = enumValue(
      req.query.sort || "joined",
      ["joined", "practised"],
      "排序",
    );
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    const rows = db
      .prepare(
        `SELECT * FROM users WHERE email LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\'
        ORDER BY created_at DESC,rowid DESC`,
      )
      .all(pattern, pattern, pattern);
    // Support staff need to see how someone signs in before helping them get back in.
    const hasWechat = hasTable(db, "wechat_identities")
      ? db.prepare("SELECT 1 FROM wechat_identities WHERE user_id=?")
      : null;
    const device = db.prepare(
      "SELECT device,COALESCE(last_seen_at,created_at) AS at FROM sessions WHERE user_id=? ORDER BY at DESC LIMIT 1",
    );
    const saved = db.prepare(
      "SELECT progress_json AS json,updated_at AS at FROM cloud_progress WHERE user_id=?",
    );
    const learning = (id) => {
      const record = saved.get(id);
      const found = record && usage(record.json);
      return found ? { ...found, syncedAt: record.at } : null;
    };
    const today = dayOf(ctx.now());
    // Accounts that WeChat's automatic review has signed in to.
    const reviewers = new Set(
      db
        .prepare(
          "SELECT DISTINCT target_id FROM audit_events WHERE action IN ('auth.wechat_login','auth.register_wechat') AND json_extract(details,'$.client')=?",
        )
        .pluck()
        .all(REVIEWER),
    );
    const list = rows
      .map((user) => ({ user, learning: learning(user.id) }))
      .filter((item) =>
        SHOWN[show](
          item.user,
          item.learning?.last,
          today,
          reviewers.has(item.user.id),
        ),
      );
    if (sort === "practised")
      list.sort((a, b) =>
        (b.learning?.last ?? "").localeCompare(a.learning?.last ?? ""),
      );
    return ok({
      items: list.slice(offset, offset + limit).map((item) => ({
        ...auth.publicUser(item.user),
        membership: memberships.get(item.user),
        wechatBound: Boolean(hasWechat?.get(item.user.id)),
        reviewer: reviewers.has(item.user.id),
        device: device.get(item.user.id) ?? null,
        learning: item.learning,
      })),
      total: list.length,
      page,
      limit,
    });
  });
  app.get("/api/admin/overview", async (req) => {
    auth.requireAdmin(req, { permission: "overview.read" });
    const users = Object.fromEntries(
      db
        .prepare("SELECT status,count(*) n FROM users GROUP BY status")
        .all()
        .map((row) => [row.status, row.n]),
    );
    const orders = Object.fromEntries(
      db
        .prepare("SELECT status,count(*) n FROM billing_orders GROUP BY status")
        .all()
        .map((row) => [row.status, row.n]),
    );
    const activeMemberships = memberships.everyonePro()
      ? db
          .prepare(
            "SELECT count(*) AS n FROM users WHERE status='active' AND role!='superadmin'",
          )
          .get().n
      : db
          .prepare(
            "SELECT count(DISTINCT user_id) AS n FROM membership_grants WHERE revoked_at IS NULL AND starts_at<=? AND expires_at>?",
          )
          .get(ctx.now().toISOString(), ctx.now().toISOString()).n;
    return ok({
      users: {
        active: 0,
        pending: 0,
        disabled: 0,
        deleted: 0,
        ...users,
        total: Object.values(users).reduce((a, b) => a + b, 0),
      },
      orders: {
        pending: 0,
        submitted: 0,
        paid: 0,
        rejected: 0,
        cancelled: 0,
        refunded: 0,
        ...orders,
      },
      activeMemberships,
      activity: activity(),
      revenueCents: db
        .prepare(
          `SELECT COALESCE(sum(amount_cents),0) AS n FROM billing_orders WHERE status='paid'`,
        )
        .get().n,
      feedbackWaiting: hasTable(db, "feedback")
        ? db
            .prepare("SELECT count(*) AS n FROM feedback WHERE status='new'")
            .get().n
        : 0,
      ...system(),
    });
  });
  app.get("/api/admin/audit", async (req) => {
    auth.requireAdmin(req, { permission: "audit.read" });
    const { page, limit, offset } = pagination(req.query);
    const group = req.query.group
      ? enumValue(req.query.group, Object.keys(AUDITED), "记录类型")
      : null;
    const names = group ? AUDITED[group] : [];
    const where = names.length
      ? `WHERE ${names.map(() => "action LIKE ?").join(" OR ")}`
      : "";
    const values = names.map((name) => `${name}.%`);
    const person = db.prepare(
      "SELECT id,name,username,CASE status WHEN 'deleted' THEN NULL ELSE email END AS email FROM users WHERE id=?",
    );
    const rows = db
      .prepare(
        `SELECT * FROM audit_events ${where} ORDER BY created_at DESC,rowid DESC LIMIT ? OFFSET ?`,
      )
      .all(...values, limit, offset);
    return ok({
      items: rows.map((row) => ({
        id: row.id,
        actorId: row.actor_id,
        action: row.action,
        targetId: row.target_id,
        actor: person.get(row.actor_id) ?? null,
        target: person.get(row.target_id) ?? null,
        details: JSON.parse(row.details),
        createdAt: row.created_at,
      })),
      total: db
        .prepare(`SELECT count(*) AS n FROM audit_events ${where}`)
        .get(...values).n,
      page,
      limit,
    });
  });
}

function registerUserCreation(app, ctx) {
  const { db, auth, now, audit } = ctx;
  app.post("/api/admin/users", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.manage",
    });
    const body = bodyOf(req, ["username", "email", "name", "role"]);
    if (body.username === undefined && body.email === undefined)
      fail(400, "invalid_input", "请填写账号名");
    const username =
      body.username === undefined
        ? null
        : textValue(body.username, "账号名", 20, 3).toLowerCase();
    if (username !== null && !/^[a-z][a-z0-9_]{2,19}$/.test(username))
      fail(
        400,
        "invalid_username",
        "账号名需为 3–20 位字母、数字或下划线，并以字母开头",
      );
    const email =
      body.email === undefined
        ? null
        : textValue(body.email, "邮箱", 254).toLowerCase();
    if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, "invalid_email", "邮箱格式无效");
    const name = textValue(body.name, "姓名", 80);
    const role = enumValue(body.role, roles, "角色");
    if (actor.role !== "superadmin" && role !== "user")
      fail(403, "role_forbidden", "仅所有者可创建管理角色");
    return ok(
      db.transaction(() => {
        if (
          email !== null &&
          db.prepare("SELECT id FROM users WHERE email=?").get(email)
        )
          fail(409, "email_exists", "此邮箱已存在");
        if (
          username !== null &&
          db.prepare("SELECT id FROM users WHERE username=?").get(username)
        )
          fail(409, "username_exists", "此账号名已存在");
        const id = randomUUID();
        const timestamp = now().toISOString();
        db.prepare(
          `INSERT INTO users(id,email,username,name,role,status,email_verified,created_at,updated_at)
        VALUES(?,?,?,?,?,'pending',0,?,?)`,
        ).run(id, email, username, name, role, timestamp, timestamp);
        const activation = auth.issueActivation(id);
        audit(actor.id, "user.invite", id, { role });
        return {
          user: auth.publicUser(
            db.prepare("SELECT * FROM users WHERE id=?").get(id),
          ),
          ...activation,
        };
      })(),
    );
  });
}

function registerUserChanges(app, ctx) {
  const { db, auth, now, audit } = ctx;
  app.patch("/api/admin/users/:id", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.manage",
    });
    const body = bodyOf(req, ["name", "status", "role", "reason"]);
    const reason = textValue(body.reason, "原因");
    return ok(
      db.transaction(() => {
        const target = userTarget(ctx, actor, req.params.id);
        const name =
          body.name === undefined
            ? target.name
            : textValue(body.name, "姓名", 80);
        const role =
          body.role === undefined
            ? target.role
            : enumValue(body.role, roles, "角色");
        const requestedStatus =
          body.status === undefined
            ? target.status
            : enumValue(body.status, ["active", "disabled"], "状态");
        const status =
          requestedStatus === "active" &&
          target.status === "disabled" &&
          !canSignIn(db, target)
            ? "pending"
            : requestedStatus;
        if (
          status === "active" &&
          !(target.status === "pending"
            ? target.password_hash
            : canSignIn(db, target))
        )
          fail(
            409,
            "activation_required",
            "待领取账号必须通过激活流程设置密码",
          );
        protectUser(ctx, actor, target, role, status);
        db.prepare(
          "UPDATE users SET name=?,role=?,status=?,updated_at=? WHERE id=?",
        ).run(name, role, status, now().toISOString(), target.id);
        if (role !== target.role || status !== target.status)
          auth.revokeSessions(target.id);
        audit(actor.id, "user.update", target.id, {
          name,
          role,
          status,
          reason,
        });
        return auth.publicUser(
          db.prepare("SELECT * FROM users WHERE id=?").get(target.id),
        );
      })(),
    );
  });
  app.delete("/api/admin/users/:id", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.delete",
    });
    const reason = textValue(bodyOf(req, ["reason"]).reason, "删除原因");
    return ok(
      db.transaction(() => {
        const target = userTarget(ctx, actor, req.params.id);
        protectUser(ctx, actor, target, "user", "deleted");
        auth.revokeSessions(target.id);
        const timestamp = now().toISOString();
        db.prepare(
          `UPDATE users SET email=?,username=NULL,reset_code_hash=NULL,avatar_updated_at=NULL,name='已删除用户',role='user',status='deleted',password_hash=NULL,email_verified=0,mfa_secret=NULL,
        mfa_pending=NULL,mfa_pending_expires=NULL,mfa_counter=-1,recovery_hashes='[]',updated_at=? WHERE id=?`,
        ).run(`deleted-${target.id}@invalid.example`, timestamp, target.id);
        cancelChallenges(db, target.id);
        for (const table of [
          "wechat_identities",
          "user_avatars",
          "cloud_progress",
          "progress_snapshots",
          "activation_tokens",
          "feedback",
          "personal_scripts",
          "personal_script_tombstones",
          "pronunciation_usage",
          "roleplay_sessions",
          "roleplay_usage",
          "roleplay_cards",
          "sentence_usage",
        ]) {
          if (
            db
              .prepare(
                "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
              )
              .get(table)
          )
            db.prepare(`DELETE FROM ${table} WHERE user_id=?`).run(target.id);
        }
        db.prepare(
          "UPDATE membership_grants SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
        ).run(timestamp, target.id);
        // Financial records retain their amounts and receipt IDs, while user-supplied identity is erased.
        db.prepare(
          `UPDATE billing_orders SET payer_name=NULL,reference=NULL WHERE user_id=?`,
        ).run(target.id);
        audit(actor.id, "user.delete", target.id, { reason });
        return { deleted: true };
      })(),
    );
  });
}

function registerUserActions(app, ctx) {
  const { db, auth, audit } = ctx;
  app.post("/api/admin/users/:id/revoke-sessions", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.reset",
    });
    const reason = textValue(bodyOf(req, ["reason"]).reason, "原因");
    const target = userTarget(ctx, actor, req.params.id);
    db.transaction(() => {
      auth.revokeSessions(target.id);
      audit(actor.id, "user.sessions_revoke", target.id, { reason });
    })();
    return ok({ revoked: true });
  });
  app.post("/api/admin/users/:id/activation", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.reset",
    });
    const reason = textValue(bodyOf(req, ["reason"]).reason, "原因");
    const target = userTarget(ctx, actor, req.params.id);
    if (target.id === actor.id)
      fail(409, "self_protected", "不能通过后台重置自己的激活信息");
    if (target.status === "disabled")
      fail(409, "user_disabled", "请先恢复账号再重置激活信息");
    return ok(
      db.transaction(() => {
        protectUser(ctx, actor, target, target.role, "pending");
        auth.revokeSessions(target.id);
        db.prepare(
          `UPDATE users SET status='pending',password_hash=NULL,mfa_secret=NULL,mfa_pending=NULL,
        mfa_pending_expires=NULL,mfa_counter=-1,recovery_hashes='[]',reset_code_hash=NULL,updated_at=? WHERE id=?`,
        ).run(ctx.now().toISOString(), target.id);
        cancelChallenges(db, target.id);
        const activation = auth.issueActivation(target.id);
        audit(actor.id, "user.activation_reset", target.id, { reason });
        return activation;
      })(),
    );
  });
  app.post("/api/admin/users/:id/membership", async (req) => {
    const actor = auth.requireAdmin(req, {
      recent: true,
      permission: "users.manage",
    });
    const body = bodyOf(req, ["planId", "days", "reason"]);
    const reason = textValue(body.reason, "原因");
    const target = userTarget(ctx, actor, req.params.id);
    if (target.role === "superadmin")
      fail(409, "superadmin_entitlements", "超级管理员已具有全部服务权益");
    return ok(
      ctx.memberships.grant(target, body.planId, body.days, reason, actor.id),
    );
  });
}
