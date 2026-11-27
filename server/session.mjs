import { randomUUID } from "node:crypto";
import { token, digest, safeEqual } from "./security.mjs";
import { HttpError } from "./errors.mjs";

export function initializeAuthTables(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin','superadmin')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','disabled','deleted')),
    password_hash TEXT, email_verified INTEGER NOT NULL DEFAULT 0, mfa_secret TEXT,
    mfa_counter INTEGER NOT NULL DEFAULT -1, mfa_pending TEXT, mfa_pending_expires TEXT,
    recovery_hashes TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, last_seen_at TEXT, reauth_until TEXT
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
  CREATE TABLE IF NOT EXISTS activation_tokens (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL,
    mfa_secret TEXT, used INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), purpose TEXT NOT NULL,
    code_hash TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS challenges_user ON challenges(user_id,purpose,created_at);
  CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset_at TEXT NOT NULL
  );`);
  if (
    !db
      .prepare("PRAGMA table_info(sessions)")
      .all()
      .some((column) => column.name === "last_seen_at")
  )
    db.exec("ALTER TABLE sessions ADD COLUMN last_seen_at TEXT");
  db.prepare(
    "UPDATE sessions SET last_seen_at=created_at WHERE last_seen_at IS NULL",
  ).run();
}

export const publicUser = (row) => ({
  id: row.id,
  email: row.email,
  name: row.name,
  role: row.role,
  status: row.status,
  emailVerified: Boolean(row.email_verified),
  mfaEnabled: Boolean(row.mfa_secret),
  createdAt: row.created_at,
});

export function createSessionService(ctx) {
  const { db, config, now } = ctx;
  let lastCleanup = +now();
  db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(
    now().toISOString(),
  );
  const cookieOptions = {
    path: "/",
    httpOnly: true,
    secure: config.production,
    sameSite: "strict",
  };
  const fail = () => {
    throw new HttpError(401, "UNAUTHENTICATED", "请先登录。");
  };
  const csrf = (raw) => digest(raw, config.sessionSecret);
  function resolve(request) {
    if (+now() - lastCleanup >= 3600000) {
      db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(
        now().toISOString(),
      );
      lastCleanup = +now();
    }
    const raw = request.cookies?.[config.cookieName];
    if (typeof raw !== "string" || raw.length > 128) return null;
    const session = db
      .prepare("SELECT * FROM sessions WHERE token_hash=? AND expires_at>?")
      .get(digest(raw), now().toISOString());
    if (!session) return null;
    const user = db
      .prepare("SELECT * FROM users WHERE id=?")
      .get(session.user_id);
    if (!user || user.status !== "active") return null;
    const admin = user.role !== "user",
      idle = admin ? 30 * 60000 : 12 * 3600000,
      absolute = admin ? 12 * 3600000 : 7 * 86400000;
    if (
      +now() - Date.parse(session.last_seen_at ?? session.created_at) >= idle ||
      +now() - Date.parse(session.created_at) >= absolute
    ) {
      db.prepare("DELETE FROM sessions WHERE id=?").run(session.id);
      return null;
    }
    db.prepare("UPDATE sessions SET last_seen_at=? WHERE id=?").run(
      now().toISOString(),
      session.id,
    );
    return { user, session, raw };
  }
  function requireUser(request) {
    const auth = resolve(request);
    if (!auth) return fail();
    if (request.headers["x-account-id"] !== auth.user.id)
      throw new HttpError(409, "ACCOUNT_CHANGED", "账号已切换，请刷新页面。");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      !safeEqual(request.headers["x-csrf-token"] ?? "", csrf(auth.raw))
    ) {
      throw new HttpError(403, "CSRF_INVALID", "请求验证失败，请刷新页面。");
    }
    request.authSession = auth.session;
    return auth.user;
  }
  function requireAdmin(request, { superOnly = false, recent = false } = {}) {
    const user = requireUser(request);
    if (
      !["admin", "superadmin"].includes(user.role) ||
      (superOnly && user.role !== "superadmin")
    )
      throw new HttpError(403, "FORBIDDEN", "没有管理权限。");
    if (
      (recent || !["GET", "HEAD", "OPTIONS"].includes(request.method)) &&
      (!request.authSession.reauth_until ||
        request.authSession.reauth_until <= now().toISOString())
    ) {
      throw new HttpError(403, "REAUTH_REQUIRED", "请重新验证身份后继续。");
    }
    return user;
  }
  function data(user, raw, reauthUntil) {
    return {
      user: publicUser(user),
      csrfToken: csrf(raw),
      reauthUntil: reauthUntil ?? null,
      membership: ctx.memberships?.get(user) ?? null,
    };
  }
  function issue(user, reply, { recent = false } = {}) {
    const raw = token(),
      stamp = now(),
      reauthUntil = recent ? new Date(+stamp + 600000).toISOString() : null;
    db.prepare("DELETE FROM sessions WHERE expires_at<=?").run(
      stamp.toISOString(),
    );
    const maxAge = user.role === "user" ? 7 * 86400 : 12 * 3600;
    db.prepare(
      "DELETE FROM sessions WHERE user_id=? AND id IN (SELECT id FROM sessions WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT -1 OFFSET 9)",
    ).run(user.id, user.id);
    db.prepare(
      "INSERT INTO sessions(id,token_hash,user_id,created_at,expires_at,last_seen_at,reauth_until) VALUES(?,?,?,?,?,?,?)",
    ).run(
      randomUUID(),
      digest(raw),
      user.id,
      stamp.toISOString(),
      new Date(+stamp + maxAge * 1000).toISOString(),
      stamp.toISOString(),
      reauthUntil,
    );
    reply.setCookie(config.cookieName, raw, { ...cookieOptions, maxAge });
    return data(user, raw, reauthUntil);
  }
  function revokeSessions(userId) {
    db.prepare("DELETE FROM sessions WHERE user_id=?").run(userId);
  }
  function clear(reply) {
    reply.clearCookie(config.cookieName, cookieOptions);
  }
  function discover(request) {
    const auth = resolve(request);
    return auth
      ? data(auth.user, auth.raw, auth.session.reauth_until)
      : { user: null, csrfToken: null, reauthUntil: null, membership: null };
  }
  return {
    requireUser,
    requireAdmin,
    issue,
    resolve,
    discover,
    clear,
    revokeSessions,
    data,
  };
}

export function createRateLimiter(ctx) {
  return function rate(key, limit = 10, period = 900000) {
    const hashed = digest(key, ctx.config.sessionSecret),
      stamp = ctx.now().toISOString();
    ctx.db.prepare("DELETE FROM rate_limits WHERE reset_at<=?").run(stamp);
    const value = ctx.db
      .prepare("SELECT count FROM rate_limits WHERE key=?")
      .get(hashed);
    if (value?.count >= limit)
      throw new HttpError(429, "RATE_LIMITED", "尝试过于频繁，请稍后重试。");
    ctx.db
      .prepare(
        "INSERT INTO rate_limits(key,count,reset_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1",
      )
      .run(hashed, new Date(+ctx.now() + period).toISOString());
  };
}
