import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { emailSchema, passwordSchema, parse, invalidAuth } from "./auth.mjs";
import { createMailer, createMailOutbox } from "./mail.mjs";
import { digest, safeEqual, createCipher } from "./security.mjs";

export function registerEmailRoutes(app, ctx, helpers) {
  const { db, config, now } = ctx;
  const {
    sessions,
    rate,
    authRate,
    passwords,
    checkMfa,
    userById,
    userByEmail,
    ok,
  } = helpers;
  const mailer = createMailer(config);
  ctx.auth.emailEnabled = mailer.enabled;
  const outbox = createMailOutbox(
    ctx,
    mailer,
    createCipher(config.encryptionKey),
  );
  ctx.auth.flushMail = outbox.flush;
  const timer = mailer.enabled
    ? setInterval(() => {
        outbox
          .flush()
          .catch(() => ctx.audit?.(null, "auth.mail_worker_failed", null, {}));
      }, 5000)
    : null;
  timer?.unref();
  app.addHook("onClose", async () => {
    if (timer) clearInterval(timer);
    await outbox.close();
  });
  const codeSchema = z.string().regex(/^\d{6}$/);
  function checkChallenge(user, purpose, code) {
    const row =
      user &&
      db
        .prepare(
          "SELECT * FROM challenges WHERE user_id=? AND purpose=? AND used=0 ORDER BY created_at DESC LIMIT 1",
        )
        .get(user.id, purpose);
    if (!row || row.expires_at <= now().toISOString() || row.attempts >= 5)
      throw invalidAuth();
    db.prepare("UPDATE challenges SET attempts=attempts+1 WHERE id=?").run(
      row.id,
    );
    if (
      !safeEqual(
        row.code_hash,
        digest(`${row.id}:${code}`, config.sessionSecret),
      )
    )
      throw invalidAuth();
    return row;
  }
  function consume(row) {
    const result = db
      .prepare(
        "UPDATE challenges SET used=1 WHERE id=? AND used=0 AND expires_at>?",
      )
      .run(row.id, now().toISOString());
    if (result.changes !== 1) throw invalidAuth();
  }
  app.post("/api/auth/email/code", async (req) => {
    mailer.requireEnabled();
    const input = parse(
      z.object({
        email: emailSchema,
        purpose: z.enum(["verify", "login", "reset"]),
      }),
      req.body,
    );
    rate(`email:ip:${req.ip}`, 30, 3600000);
    rate(`email:target:${input.email}`, 8, 3600000);
    rate("email:global", 200, 3600000);
    const user =
      input.purpose === "verify"
        ? sessions.requireUser(req)
        : userByEmail(input.email);
    if (input.purpose === "verify" && user.email !== input.email)
      throw invalidAuth();
    rate(`email:resend:${input.email}:${input.purpose}`, 1, 60000);
    if (user?.status !== "active") return ok({ accepted: true });
    const id = randomUUID(),
      code = String(randomInt(0, 1000000)).padStart(6, "0"),
      stamp = now();
    db.transaction(() => {
      db.prepare(
        "UPDATE challenges SET used=1 WHERE user_id=? AND purpose=?",
      ).run(user.id, input.purpose);
      db.prepare(
        "INSERT INTO challenges(id,user_id,purpose,code_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)",
      ).run(
        id,
        user.id,
        input.purpose,
        digest(`${id}:${code}`, config.sessionSecret),
        new Date(+stamp + 600000).toISOString(),
        stamp.toISOString(),
      );
      outbox.enqueue(
        id,
        { email: user.email, code, purpose: input.purpose },
        new Date(+stamp + 600000).toISOString(),
      );
    })();
    return ok({ accepted: true });
  });
  app.post("/api/auth/email/verify", (req) => {
    mailer.requireEnabled();
    const user = sessions.requireUser(req),
      input = parse(z.object({ code: codeSchema }), req.body);
    authRate(req, user.email, "verify");
    const challenge = checkChallenge(user, "verify", input.code);
    db.transaction(() => {
      consume(challenge);
      db.prepare(
        "UPDATE users SET email_verified=1,updated_at=? WHERE id=?",
      ).run(now().toISOString(), user.id);
    })();
    return ok({ user: ctx.auth.publicUser(userById(user.id)) });
  });
  app.post("/api/auth/email/login", (req, reply) => {
    mailer.requireEnabled();
    const input = parse(
      z.object({
        email: emailSchema,
        code: codeSchema,
        totp: z.string().max(16).optional(),
      }),
      req.body,
    );
    authRate(req, input.email, "email-login");
    const user = userByEmail(input.email);
    if (!user || user.status !== "active") throw invalidAuth();
    const challenge = checkChallenge(user, "login", input.code);
    return db.transaction(() => {
      const recent = checkMfa(user, input);
      consume(challenge);
      db.prepare(
        "UPDATE users SET email_verified=1,updated_at=? WHERE id=?",
      ).run(now().toISOString(), user.id);
      return ok(sessions.issue(userById(user.id), reply, { recent }));
    })();
  });
  app.post("/api/auth/password/reset", async (req, reply) => {
    mailer.requireEnabled();
    const input = parse(
      z.object({
        email: emailSchema,
        code: codeSchema,
        password: passwordSchema,
        totp: z.string().max(16).optional(),
      }),
      req.body,
    );
    authRate(req, input.email, "reset");
    const user = userByEmail(input.email);
    if (!user || user.status !== "active") throw invalidAuth();
    const challenge = checkChallenge(user, "reset", input.code);
    const hashed = await passwords.hash(input.password);
    return db.transaction(() => {
      const fresh = userById(user.id);
      if (fresh.status !== "active") throw invalidAuth();
      checkMfa(fresh, input);
      consume(challenge);
      db.prepare(
        "UPDATE users SET password_hash=?,email_verified=1,mfa_pending=NULL,mfa_pending_expires=NULL,updated_at=? WHERE id=?",
      ).run(hashed, now().toISOString(), user.id);
      sessions.revokeSessions(user.id);
      db.prepare("UPDATE challenges SET used=1 WHERE user_id=?").run(user.id);
      sessions.clear(reply);
      ctx.audit?.(user.id, "auth.password_reset", user.id, {});
      return ok({ reset: true });
    })();
  });
}
