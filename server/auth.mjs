import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { HttpError } from "./errors.mjs";
import {
  hashPassword,
  verifyPassword,
  token,
  digest,
  createCipher,
  safeEqual,
  DUMMY_PASSWORD_HASH,
} from "./security.mjs";
import { newTotp, verifyTotp, recoveryCodes } from "./totp.mjs";
import {
  initializeAuthTables,
  createSessionService,
  createRateLimiter,
  publicUser,
} from "./session.mjs";
import { registerEmailRoutes } from "./auth-email.mjs";
import { registerAccountRoutes } from "./account.mjs";
import { registerWechatRoutes } from "./wechat.mjs";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
const WEAK_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "passw0rd",
  "qwertyuiop",
  "qwerty123",
  "1q2w3e4r",
  "1qaz2wsx",
  "abc12345",
  "abcd1234",
  "a1234567",
  "a12345678",
  "iloveyou",
  "woaini1314",
  "lingoquest",
]);
/** Long enough to resist guessing without the old 10-character hurdle; obvious choices are refused. */
export const passwordSchema = z
  .string()
  .min(8)
  .max(128)
  .refine(
    (value) =>
      !/^\d+$/.test(value) &&
      new Set(value).size >= 4 &&
      !WEAK_PASSWORDS.has(value.toLowerCase()),
  );
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "root",
  "system",
  "support",
  "owner",
  "superadmin",
  "lingoquest",
  "official",
  "guest",
  "null",
  "undefined",
]);
/** The login name: 3–20 letters, digits or underscores, starting with a letter; case does not matter. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,19}$/)
  .refine((value) => !RESERVED_USERNAMES.has(value));
/** What a person types to sign in: their username, or the e-mail of an older account. */
export const accountSchema = z.string().trim().toLowerCase().min(3).max(254);
export const nameSchema = z.string().trim().min(1).max(60);
const RESET_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** 20 characters without look-alikes (about 99 bits), shown once and stored only as a keyed hash. */
export function newResetCode() {
  const chars = Array.from(
    { length: 20 },
    () => RESET_ALPHABET[randomInt(RESET_ALPHABET.length)],
  ).join("");
  return chars.match(/.{5}/g).join("-");
}
export const normalizeResetCode = (value) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Field-specific messages, so a learner knows which rule a rejected form broke. */
const FIELD_MESSAGES = {
  password: "密码至少 8 位，至少 4 种不同字符，不能是纯数字或常见密码。",
  newPassword: "新密码至少 8 位，至少 4 种不同字符，不能是纯数字或常见密码。",
  username:
    "账号名需要 3–20 位，以字母开头，只用字母、数字和下划线；部分名称已保留。",
  account: "请填写账号名（或旧账号的邮箱）。",
  name: "昵称需要 1–60 个字。",
  code: "请填写验证码或找回码。",
};
export function parse(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const field = result.error.issues
      .map((issue) => issue.path[0])
      .find((key) => FIELD_MESSAGES[key]);
    throw new HttpError(
      400,
      "INVALID_INPUT",
      FIELD_MESSAGES[field] ?? "请检查填写内容。",
    );
  }
  return result.data;
}
export const invalidAuth = () =>
  new HttpError(401, "INVALID_CREDENTIALS", "账号或验证信息不正确。");
const invalidActivation = () =>
  new HttpError(400, "INVALID_ACTIVATION", "激活链接无效或已过期。");
const secondFactor = {
  totp: z.string().max(16).optional(),
  recoveryCode: z.string().max(64).optional(),
};

export function initializeAuth(app, ctx) {
  initializeAuthTables(ctx.db);
  const { db, config, now } = ctx;
  if (config.production && (config.testPasswordHasher || config.mailTransport))
    throw new Error("Test auth adapters are forbidden in production");
  const passwords = config.testPasswordHasher ?? {
    hash: hashPassword,
    verify: verifyPassword,
  };
  const sessions = createSessionService(ctx),
    rate = createRateLimiter(ctx),
    cipher = createCipher(config.encryptionKey);
  const userById = (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id);
  const userByEmail = (email) =>
    db.prepare("SELECT * FROM users WHERE email=?").get(email);
  const userByAccount = (account) =>
    account.includes("@")
      ? userByEmail(account)
      : db.prepare("SELECT * FROM users WHERE username=?").get(account);
  /** `subject` is whatever identifies the target: the typed account, or a signed-in user's id. */
  function authRate(req, subject, kind = "login") {
    rate(`${kind}:ip:${req.ip}`, 40);
    rate(`${kind}:email:${subject}`, 10);
  }
  const resetHash = (code) =>
    digest(`reset-code:${normalizeResetCode(code)}`, config.sessionSecret);
  /** Replace the account's recovery code and hand back the only readable copy. */
  function rotateResetCode(userId) {
    const code = newResetCode();
    db.prepare("UPDATE users SET reset_code_hash=? WHERE id=?").run(
      resetHash(code),
      userId,
    );
    return code;
  }
  const unavailable = () =>
    new HttpError(
      400,
      "REGISTRATION_UNAVAILABLE",
      "这个账号名不可用，请换一个；已有账号请直接登录。",
    );
  async function checkPassword(user, password) {
    // The same expensive password operation runs for unknown emails to reduce account enumeration.
    const valid = await passwords.verify(
      password,
      user?.password_hash ?? dummyHash,
    );
    if (!user || user.status !== "active" || !valid) throw invalidAuth();
  }
  const dummyHash = DUMMY_PASSWORD_HASH;
  function checkMfa(user, input) {
    if (!user.mfa_secret) {
      return false;
    }
    if (input.recoveryCode) {
      const hashes = JSON.parse(user.recovery_hashes),
        hashed = digest(input.recoveryCode, config.sessionSecret);
      if (!hashes.some((value) => safeEqual(value, hashed)))
        throw invalidAuth();
      const updated = db
        .prepare(
          "UPDATE users SET recovery_hashes=? WHERE id=? AND recovery_hashes=?",
        )
        .run(
          JSON.stringify(hashes.filter((value) => !safeEqual(value, hashed))),
          user.id,
          user.recovery_hashes,
        );
      if (updated.changes !== 1) throw invalidAuth();
    } else {
      const counter = verifyTotp(
        cipher.decrypt(user.mfa_secret),
        input.totp,
        now(),
        user.mfa_counter,
      );
      if (counter === null) throw invalidAuth();
      const updated = db
        .prepare("UPDATE users SET mfa_counter=? WHERE id=? AND mfa_counter<?")
        .run(counter, user.id, counter);
      if (updated.changes !== 1) throw invalidAuth();
    }
    return true;
  }
  function issueActivation(userId) {
    const user = userById(userId);
    if (!user || user.status !== "pending") throw invalidActivation();
    const raw = token(),
      expiresAt = new Date(+now() + 86400000).toISOString();
    db.transaction(() => {
      db.prepare("DELETE FROM activation_tokens WHERE user_id=?").run(userId);
      db.prepare(
        "INSERT INTO activation_tokens(token_hash,user_id,expires_at) VALUES(?,?,?)",
      ).run(digest(raw), userId, expiresAt);
    })();
    return { activationToken: raw, expiresAt };
  }
  function activation(raw) {
    const row = db
      .prepare(
        "SELECT * FROM activation_tokens WHERE token_hash=? AND used=0 AND expires_at>?",
      )
      .get(digest(raw), now().toISOString());
    const user = row && userById(row.user_id);
    if (!row || user?.status !== "pending") throw invalidActivation();
    return { row, user };
  }
  /**
   * Checks, hashes and inserts a learner account; `extra` runs inside the same transaction
   * (for example to link a WeChat identity). Returns the new id and its one-time recovery code.
   */
  async function createAccount(req, input, extra = () => {}) {
    // A separate hourly budget per address, on top of the short-window limits below.
    rate(`signup:ip:${req.ip}`, 20, 3600000);
    authRate(req, input.username ?? input.email, "register");
    if (input.username && input.password.toLowerCase().includes(input.username))
      throw new HttpError(400, "WEAK_PASSWORD", "密码不能包含账号名。");
    if (
      (input.email &&
        (input.email === config.ownerEmail?.toLowerCase() ||
          userByEmail(input.email))) ||
      (input.username && userByAccount(input.username))
    )
      throw unavailable();
    const hash = await passwords.hash(input.password),
      id = randomUUID(),
      stamp = now().toISOString();
    return db.transaction(() => {
      try {
        db.prepare(
          "INSERT INTO users(id,email,username,name,role,status,password_hash,created_at,updated_at) VALUES(?,?,?,?,'user','active',?,?,?)",
        ).run(
          id,
          input.email ?? null,
          input.username ?? null,
          input.name ?? input.username,
          hash,
          stamp,
          stamp,
        );
      } catch (error) {
        if (error.code?.startsWith("SQLITE_CONSTRAINT")) throw unavailable();
        throw error;
      }
      extra(id);
      const resetCode = rotateResetCode(id);
      ctx.audit?.(id, "auth.register", id, {});
      return { id, resetCode };
    })();
  }
  const ok = (data) => ({ success: true, data });
  ctx.auth = {
    requireUser: sessions.requireUser,
    requireAdmin: sessions.requireAdmin,
    publicUser,
    issueActivation,
    revokeSessions: sessions.revokeSessions,
  };
  app.get("/api/session", (req) => ok(sessions.discover(req)));
  app.post("/api/auth/register", async (req, reply) => {
    if (!config.registrationEnabled)
      throw new HttpError(403, "REGISTRATION_DISABLED", "暂未开放注册。");
    const input = parse(
      z
        .object({
          username: usernameSchema.optional(),
          // Clients cached before 0.24 register with an e-mail instead; the app no longer asks for one.
          email: emailSchema.optional(),
          name: nameSchema.optional(),
          password: passwordSchema,
        })
        .refine((value) => value.username || (value.email && value.name)),
      req.body,
    );
    const { id, resetCode } = await createAccount(req, input);
    return ok({ ...sessions.issue(userById(id), reply), resetCode });
  });
  app.post("/api/auth/login", async (req, reply) => {
    const input = parse(
      z
        .object({
          account: accountSchema.optional(),
          // Clients cached before 0.24 still send "email".
          email: accountSchema.optional(),
          password: z.string().max(128),
          ...secondFactor,
        })
        .refine((value) => value.account || value.email),
      req.body,
    );
    const account = input.account ?? input.email;
    authRate(req, account);
    const user = userByAccount(account);
    await checkPassword(user, input.password);
    return db.transaction(() => {
      const fresh = userById(user.id);
      if (
        fresh.status !== "active" ||
        fresh.password_hash !== user.password_hash
      )
        throw invalidAuth();
      const verifiedMfa = checkMfa(fresh, input);
      return ok(
        sessions.issue(fresh, reply, {
          recent: verifiedMfa || fresh.role !== "user",
        }),
      );
    })();
  });
  app.post("/api/auth/logout", (req, reply) => {
    sessions.requireUser(req);
    db.prepare("DELETE FROM sessions WHERE id=?").run(req.authSession.id);
    sessions.clear(reply);
    return ok({ loggedOut: true });
  });
  app.post("/api/auth/logout-all", (req, reply) => {
    const user = sessions.requireUser(req);
    sessions.revokeSessions(user.id);
    sessions.clear(reply);
    ctx.audit?.(user.id, "auth.logout_all", user.id, {});
    return ok({ loggedOut: true });
  });
  app.post("/api/auth/reauth", async (req) => {
    const user = sessions.requireUser(req),
      input = parse(
        z.object({ password: z.string().max(128), ...secondFactor }),
        req.body,
      );
    authRate(req, user.id, "reauth");
    await checkPassword(user, input.password);
    sessions.requireUser(req);
    checkMfa(userById(user.id), input);
    const reauthUntil = new Date(+now() + 600000).toISOString();
    db.prepare("UPDATE sessions SET reauth_until=? WHERE id=?").run(
      reauthUntil,
      req.authSession.id,
    );
    return ok({ reauthUntil });
  });
  app.post("/api/auth/password/change", async (req, reply) => {
    const user = sessions.requireUser(req),
      input = parse(
        z.object({
          currentPassword: z.string().max(128),
          newPassword: passwordSchema,
          ...secondFactor,
        }),
        req.body,
      );
    authRate(req, user.id, "password");
    await checkPassword(user, input.currentPassword);
    const hashed = await passwords.hash(input.newPassword);
    return db.transaction(() => {
      const fresh = sessions.requireUser(req);
      if (fresh.password_hash !== user.password_hash) throw invalidAuth();
      checkMfa(fresh, input);
      db.prepare(
        "UPDATE users SET password_hash=?,mfa_pending=NULL,mfa_pending_expires=NULL,updated_at=? WHERE id=?",
      ).run(hashed, now().toISOString(), user.id);
      sessions.revokeSessions(user.id);
      db.prepare("UPDATE challenges SET used=1 WHERE user_id=?").run(user.id);
      sessions.clear(reply);
      ctx.audit?.(user.id, "auth.password_changed", user.id, {});
      return ok({ loggedOut: true });
    })();
  });
  app.post("/api/auth/activation/prepare", (req) => {
    rate(`activation:ip:${req.ip}`, 30);
    const input = parse(
      z.object({ token: z.string().min(32).max(128) }),
      req.body,
    );
    const { user } = activation(input.token);
    return ok({
      email: user.email ?? null,
      username: user.username ?? null,
      name: user.name,
      role: user.role,
    });
  });
  app.post("/api/auth/activate", async (req, reply) => {
    rate(`activate:ip:${req.ip}`, 10);
    const input = parse(
      z.object({
        token: z.string().min(32).max(128),
        name: nameSchema,
        password: passwordSchema,
      }),
      req.body,
    );
    activation(input.token);
    const hash = await passwords.hash(input.password);
    return db.transaction(() => {
      const { row, user } = activation(input.token);
      // Legacy activation links may contain an unconfirmed MFA setup. Activation
      // now uses the password only; optional MFA requires explicit enrollment.
      db.prepare(
        "UPDATE users SET name=?,password_hash=?,status='active',mfa_secret=NULL,mfa_counter=-1,recovery_hashes='[]',mfa_pending=NULL,mfa_pending_expires=NULL,updated_at=? WHERE id=?",
      ).run(input.name, hash, now().toISOString(), user.id);
      db.prepare(
        "UPDATE activation_tokens SET used=1,mfa_secret=NULL WHERE token_hash=?",
      ).run(row.token_hash);
      const resetCode = rotateResetCode(user.id);
      ctx.audit?.(user.id, "auth.activated", user.id, {});
      return ok({
        session: sessions.issue(userById(user.id), reply, {
          recent: user.role !== "user",
        }),
        resetCode,
      });
    })();
  });
  app.post("/api/auth/mfa/prepare", async (req) => {
    const user = sessions.requireUser(req),
      input = parse(z.object({ password: z.string().max(128) }), req.body);
    authRate(req, user.id, "mfa");
    await checkPassword(user, input.password);
    const fresh = sessions.requireUser(req);
    if (fresh.mfa_secret)
      throw new HttpError(409, "MFA_ALREADY_ENABLED", "双重验证已启用。");
    const setup = newTotp(user.username ?? user.email);
    db.prepare(
      "UPDATE users SET mfa_pending=?,mfa_pending_expires=? WHERE id=?",
    ).run(
      cipher.encrypt(setup.secret),
      new Date(+now() + 600000).toISOString(),
      user.id,
    );
    return ok(setup);
  });
  app.post("/api/auth/mfa/enable", (req) => {
    const user = sessions.requireUser(req),
      input = parse(z.object({ code: z.string().max(16) }), req.body);
    authRate(req, user.id, "mfa-enable");
    if (
      user.mfa_secret ||
      !user.mfa_pending ||
      user.mfa_pending_expires <= now().toISOString()
    )
      throw invalidAuth();
    const counter = verifyTotp(
      cipher.decrypt(user.mfa_pending),
      input.code,
      now(),
      -1,
    );
    if (counter === null) throw invalidAuth();
    const codes = recoveryCodes();
    db.transaction(() => {
      db.prepare(
        "UPDATE users SET mfa_secret=mfa_pending,mfa_pending=NULL,mfa_pending_expires=NULL,mfa_counter=?,recovery_hashes=?,updated_at=? WHERE id=?",
      ).run(
        counter,
        JSON.stringify(codes.map((c) => digest(c, config.sessionSecret))),
        now().toISOString(),
        user.id,
      );
      db.prepare("DELETE FROM sessions WHERE user_id=? AND id<>?").run(
        user.id,
        req.authSession.id,
      );
      db.prepare("UPDATE sessions SET reauth_until=? WHERE id=?").run(
        new Date(+now() + 600000).toISOString(),
        req.authSession.id,
      );
    })();
    ctx.audit?.(user.id, "auth.mfa_enabled", user.id, {});
    return ok({ recoveryCodes: codes });
  });
  registerWechatRoutes(app, ctx, {
    sessions,
    rate,
    authRate,
    checkPassword,
    checkMfa,
    userById,
    userByAccount,
    createAccount,
    ok,
  });
  registerAccountRoutes(app, ctx, {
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
  });
  registerEmailRoutes(app, ctx, {
    sessions,
    rate,
    authRate,
    passwords,
    checkMfa,
    userById,
    userByEmail,
    ok,
  });
  return ctx.auth;
}
