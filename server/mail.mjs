import nodemailer from "nodemailer";
import { HttpError } from "./errors.mjs";

export function createMailer(config) {
  if (config.production && config.mailTransport)
    throw new Error("Test mail transport forbidden in production");
  const enabled =
    Boolean(config.smtp?.host && config.smtp?.from) ||
    Boolean(config.mailTransport);
  const transport =
    config.mailTransport ??
    (enabled
      ? nodemailer.createTransport({
          host: config.smtp.host,
          port: config.smtp.port,
          secure: config.smtp.secure,
          auth: { user: config.smtp.user, pass: config.smtp.pass },
          requireTLS: Boolean(config.production && !config.smtp.secure),
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        })
      : null);
  function requireEnabled() {
    if (!enabled)
      throw new HttpError(
        503,
        "EMAIL_DISABLED",
        "邮件服务暂未配置，请联系管理员协助。",
      );
  }
  async function send(email, code, purpose) {
    requireEnabled();
    const title = { verify: "验证邮箱", login: "登录账号", reset: "重置密码" }[
      purpose
    ];
    try {
      await transport.sendMail({
        from: config.smtp?.from ?? "test@example.com",
        to: email,
        subject: `LingoQuest ${title}验证码`,
        text: `您的${title}验证码是 ${code}，10分钟内有效。请勿向他人透露。若非本人操作，请忽略此邮件。`,
      });
    } catch {
      throw new HttpError(
        503,
        "EMAIL_UNAVAILABLE",
        "邮件服务暂时不可用，请稍后重试或联系管理员。",
      );
    }
  }
  return { enabled, requireEnabled, send };
}

/** Durable encrypted delivery separates public responses from recipient existence and SMTP latency. */
export function createMailOutbox(ctx, mailer, cipher) {
  const { db, now } = ctx;
  db.exec(`CREATE TABLE IF NOT EXISTS mail_outbox (
    id TEXT PRIMARY KEY, challenge_id TEXT NOT NULL, encrypted_payload TEXT,
    expires_at TEXT NOT NULL, next_attempt_at TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending'
  ); CREATE INDEX IF NOT EXISTS mail_outbox_pending ON mail_outbox(status,next_attempt_at);`);
  // A process stop during delivery may resend the same single-use code; no new credentials are issued.
  db.prepare(
    "UPDATE mail_outbox SET status=CASE WHEN attempts<3 THEN 'pending' ELSE 'failed' END,encrypted_payload=CASE WHEN attempts<3 THEN encrypted_payload ELSE NULL END WHERE status='sending'",
  ).run();
  let running = null;
  function enqueue(id, payload, expiresAt) {
    db.prepare(
      "INSERT INTO mail_outbox(id,challenge_id,encrypted_payload,expires_at,next_attempt_at) VALUES(?,?,?,?,?)",
    ).run(
      id,
      id,
      cipher.encrypt(JSON.stringify(payload)),
      expiresAt,
      now().toISOString(),
    );
  }
  function challengeIsActive(challengeId) {
    return db
      .prepare(
        "SELECT c.id FROM challenges c JOIN users u ON u.id=c.user_id WHERE c.id=? AND c.used=0 AND c.expires_at>? AND u.status='active'",
      )
      .get(challengeId, now().toISOString());
  }
  async function deliver(row) {
    if (!challengeIsActive(row.challenge_id)) {
      db.prepare(
        "UPDATE mail_outbox SET status='cancelled',encrypted_payload=NULL WHERE id=?",
      ).run(row.id);
      return;
    }
    if (
      db
        .prepare(
          "UPDATE mail_outbox SET status='sending',attempts=attempts+1 WHERE id=? AND status='pending'",
        )
        .run(row.id).changes !== 1
    )
      return;
    let payload;
    try {
      payload = JSON.parse(cipher.decrypt(row.encrypted_payload));
      await mailer.send(payload.email, payload.code, payload.purpose);
      db.prepare(
        "UPDATE mail_outbox SET status='sent',encrypted_payload=NULL WHERE id=? AND status='sending'",
      ).run(row.id);
    } catch {
      db.transaction(() => {
        const active = challengeIsActive(row.challenge_id);
        const retry = Boolean(
          active &&
          row.attempts + 1 < 3 &&
          row.expires_at > now().toISOString(),
        );
        // Never restore ciphertext from the stale row captured before awaiting SMTP.
        const updated = db
          .prepare(
            "UPDATE mail_outbox SET status=?,encrypted_payload=CASE WHEN ? THEN encrypted_payload ELSE NULL END,next_attempt_at=? WHERE id=? AND status='sending'",
          )
          .run(
            !active ? "cancelled" : retry ? "pending" : "failed",
            retry ? 1 : 0,
            new Date(+now() + 60000).toISOString(),
            row.id,
          );
        if (updated.changes === 1 && active)
          ctx.audit?.(null, "auth.mail_delivery_failed", null, {
            purpose: payload?.purpose ?? "unknown",
            attempt: row.attempts + 1,
            willRetry: retry,
          });
      })();
    }
  }
  async function work() {
    db.prepare("DELETE FROM mail_outbox WHERE expires_at<=?").run(
      now().toISOString(),
    );
    const rows = db
      .prepare(
        "SELECT * FROM mail_outbox WHERE status='pending' AND next_attempt_at<=? ORDER BY next_attempt_at LIMIT 20",
      )
      .all(now().toISOString());
    for (const row of rows) await deliver(row);
  }
  function flush() {
    if (!running)
      running = work().finally(() => {
        running = null;
      });
    return running;
  }
  return { enqueue, flush, close: () => running ?? Promise.resolve() };
}
