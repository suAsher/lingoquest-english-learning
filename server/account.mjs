import { z } from "zod";
import { HttpError } from "./errors.mjs";
import { safeEqual } from "./security.mjs";
import { publicUser } from "./session.mjs";
import {
  accountSchema,
  invalidAuth,
  nameSchema,
  parse,
  passwordSchema,
  usernameSchema,
} from "./auth.mjs";

/** Self-service account routes: recovery without e-mail or SMS, profile, and the device list. */
export function registerAccountRoutes(app, ctx, tools) {
  const { db, now } = ctx;
  const {
    sessions,
    rate,
    authRate,
    passwords,
    checkPassword,
    checkMfa,
    userById,
    userByAccount,
    resetHash,
    rotateResetCode,
    ok,
  } = tools;

  db.exec(`CREATE TABLE IF NOT EXISTS user_avatars (
    user_id TEXT PRIMARY KEY REFERENCES users(id), mime TEXT NOT NULL, data BLOB NOT NULL, updated_at TEXT NOT NULL
  )`);
  const AVATAR_BYTES = 150_000;
  /** Only real JPEG, PNG or WebP pictures are kept; the type comes from the bytes, not the client. */
  function avatarType(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
      return "image/jpeg";
    if (
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    )
      return "image/png";
    if (
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    )
      return "image/webp";
    return null;
  }

  // The learner's own choice in WeChat's avatar picker; nothing is read from WeChat otherwise.
  app.post("/api/me/avatar", { bodyLimit: 260_000 }, (req) => {
    const user = sessions.requireUser(req);
    const input = parse(
      z.object({ imageBase64: z.string().min(100).max(210_000) }),
      req.body,
    );
    rate(`avatar:${user.id}`, 20, 3600000);
    const bytes = Buffer.from(input.imageBase64, "base64");
    const mime = avatarType(bytes);
    if (
      !mime ||
      bytes.length > AVATAR_BYTES ||
      bytes.toString("base64") !== input.imageBase64
    )
      throw new HttpError(
        400,
        "INVALID_AVATAR",
        "头像需要是 150KB 以内的图片。",
      );
    const stamp = now().toISOString();
    db.transaction(() => {
      db.prepare(
        "INSERT INTO user_avatars(user_id,mime,data,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET mime=excluded.mime,data=excluded.data,updated_at=excluded.updated_at",
      ).run(user.id, mime, bytes, stamp);
      db.prepare(
        "UPDATE users SET avatar_updated_at=?,updated_at=? WHERE id=?",
      ).run(stamp, stamp, user.id);
    })();
    return ok({ user: publicUser(userById(user.id)) });
  });

  app.delete("/api/me/avatar", (req) => {
    const user = sessions.requireUser(req);
    db.transaction(() => {
      db.prepare("DELETE FROM user_avatars WHERE user_id=?").run(user.id);
      db.prepare("UPDATE users SET avatar_updated_at=NULL WHERE id=?").run(
        user.id,
      );
    })();
    return ok({ user: publicUser(userById(user.id)) });
  });

  // Served by unguessable account id so the mini program's <image> can show it without a token.
  app.get("/api/avatars/:id", (req, reply) => {
    const row = db
      .prepare("SELECT mime,data FROM user_avatars WHERE user_id=?")
      .get(String(req.params.id).slice(0, 64));
    if (!row) throw new HttpError(404, "AVATAR_NOT_FOUND", "没有头像。");
    reply.header("Content-Type", row.mime);
    reply.header("Content-Security-Policy", "default-src 'none'");
    return reply.send(row.data);
  });

  // The recovery code stands in for the mailbox this deployment does not have.
  app.post("/api/auth/recover", async (req, reply) => {
    const input = parse(
      z.object({
        account: accountSchema,
        resetCode: z.string().min(16).max(64),
        password: passwordSchema,
        totp: z.string().max(16).optional(),
      }),
      req.body,
    );
    authRate(req, input.account, "recover");
    const user = userByAccount(input.account);
    // Hash before checking so a wrong account costs the same as a wrong code.
    const hashed = await passwords.hash(input.password);
    if (
      !user ||
      user.status !== "active" ||
      !user.reset_code_hash ||
      !safeEqual(user.reset_code_hash, resetHash(input.resetCode))
    )
      throw invalidAuth();
    return db.transaction(() => {
      const fresh = userById(user.id);
      if (
        fresh.status !== "active" ||
        fresh.reset_code_hash !== user.reset_code_hash
      )
        throw invalidAuth();
      checkMfa(fresh, input);
      db.prepare(
        "UPDATE users SET password_hash=?,mfa_pending=NULL,mfa_pending_expires=NULL,updated_at=? WHERE id=?",
      ).run(hashed, now().toISOString(), user.id);
      sessions.revokeSessions(user.id);
      db.prepare("UPDATE challenges SET used=1 WHERE user_id=?").run(user.id);
      // A used code is spent: the account gets a new one, shown once.
      const resetCode = rotateResetCode(user.id);
      ctx.audit?.(user.id, "auth.recovered", user.id, {});
      return ok({ ...sessions.issue(userById(user.id), reply), resetCode });
    })();
  });

  app.post("/api/me/reset-code", async (req) => {
    const user = sessions.requireUser(req),
      input = parse(z.object({ password: z.string().max(128) }), req.body);
    authRate(req, user.id, "reset-code");
    await checkPassword(user, input.password);
    const fresh = sessions.requireUser(req);
    if (fresh.password_hash !== user.password_hash) throw invalidAuth();
    const resetCode = rotateResetCode(user.id);
    ctx.audit?.(user.id, "auth.reset_code_rotated", user.id, {});
    return ok({ resetCode });
  });

  // A one-tap WeChat account chooses its web password (and optionally a nicer name) once.
  app.post("/api/me/password/set", async (req) => {
    const user = sessions.requireUser(req);
    const input = parse(
      z.object({
        password: passwordSchema,
        username: usernameSchema.optional(),
      }),
      req.body,
    );
    rate(`password-set:${user.id}`, 10, 3600000);
    if (user.password_hash)
      throw new HttpError(
        409,
        "PASSWORD_ALREADY_SET",
        "已经设置过密码，请在网页版“账号与安全”里修改。",
      );
    const username = input.username ?? user.username;
    if (input.password.toLowerCase().includes(username))
      throw new HttpError(400, "WEAK_PASSWORD", "密码不能包含账号名。");
    const holder = userByAccount(username);
    if (holder && holder.id !== user.id)
      throw new HttpError(409, "USERNAME_TAKEN", "这个账号名已被使用。");
    const hash = await passwords.hash(input.password);
    return db.transaction(() => {
      const fresh = sessions.requireUser(req);
      if (fresh.password_hash)
        throw new HttpError(409, "PASSWORD_ALREADY_SET", "已经设置过密码。");
      try {
        db.prepare(
          "UPDATE users SET username=?,password_hash=?,updated_at=? WHERE id=?",
        ).run(username, hash, now().toISOString(), user.id);
      } catch (error) {
        if (error.code?.startsWith("SQLITE_CONSTRAINT"))
          throw new HttpError(409, "USERNAME_TAKEN", "这个账号名已被使用。");
        throw error;
      }
      const resetCode = rotateResetCode(user.id);
      ctx.audit?.(user.id, "auth.password_set", user.id, {});
      return ok({ user: publicUser(userById(user.id)), resetCode });
    })();
  });

  app.post("/api/me/profile", (req) => {
    const user = sessions.requireUser(req),
      input = parse(z.object({ name: nameSchema }), req.body);
    rate(`profile:${user.id}`, 20, 3600000);
    db.prepare("UPDATE users SET name=?,updated_at=? WHERE id=?").run(
      input.name,
      now().toISOString(),
      user.id,
    );
    return ok({ user: publicUser(userById(user.id)) });
  });

  // The username is a way in, so changing it asks for the password again.
  app.post("/api/me/username", async (req) => {
    const user = sessions.requireUser(req),
      input = parse(
        z.object({ username: usernameSchema, password: z.string().max(128) }),
        req.body,
      );
    authRate(req, user.id, "username");
    await checkPassword(user, input.password);
    sessions.requireUser(req);
    const taken = new HttpError(409, "USERNAME_TAKEN", "这个账号名已被使用。");
    const holder = userByAccount(input.username);
    if (holder && holder.id !== user.id) throw taken;
    try {
      db.prepare("UPDATE users SET username=?,updated_at=? WHERE id=?").run(
        input.username,
        now().toISOString(),
        user.id,
      );
    } catch (error) {
      if (error.code?.startsWith("SQLITE_CONSTRAINT")) throw taken;
      throw error;
    }
    ctx.audit?.(user.id, "auth.username_changed", user.id, {});
    return ok({ user: publicUser(userById(user.id)) });
  });

  app.get("/api/me/sessions", (req) => {
    const user = sessions.requireUser(req);
    const rows = db
      .prepare(
        "SELECT id,device,created_at,last_seen_at FROM sessions WHERE user_id=? AND expires_at>? ORDER BY last_seen_at DESC,rowid DESC",
      )
      .all(user.id, now().toISOString());
    return ok({
      items: rows.map((row) => ({
        id: row.id,
        device: row.device || "未知设备",
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at ?? row.created_at,
        current: row.id === req.authSession.id,
      })),
    });
  });

  app.delete("/api/me/sessions/:id", (req) => {
    const user = sessions.requireUser(req);
    if (req.params.id === req.authSession.id)
      throw new HttpError(409, "CURRENT_SESSION", "当前设备请使用“退出登录”。");
    const result = db
      .prepare("DELETE FROM sessions WHERE id=? AND user_id=?")
      .run(req.params.id, user.id);
    if (result.changes !== 1)
      throw new HttpError(404, "SESSION_NOT_FOUND", "这台设备已经退出。");
    ctx.audit?.(user.id, "auth.session_revoked", user.id, {});
    return ok({ revoked: true });
  });
}
