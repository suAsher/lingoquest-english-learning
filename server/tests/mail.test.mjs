import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { createMailer } from "../mail.mjs";

test("SMTP auth is nested and production STARTTLS is mandatory", async (t) => {
  let options, message;
  t.mock.method(nodemailer, "createTransport", (value) => {
    options = value;
    return {
      sendMail: async (value) => {
        message = value;
      },
    };
  });
  const mailer = createMailer({
    production: true,
    smtp: {
      host: "smtp.example.com",
      port: 587,
      secure: false,
      user: "mailer",
      pass: "private-password",
      from: "sender@example.com",
    },
  });
  await mailer.send("recipient@example.com", "123456", "verify");
  assert.deepEqual(options.auth, { user: "mailer", pass: "private-password" });
  assert.equal(options.requireTLS, true);
  assert.equal(options.user, undefined);
  assert.equal(options.pass, undefined);
  assert.equal(message.from, "sender@example.com");
  assert.equal(message.to, "recipient@example.com");
  const tls = createMailer({
    production: true,
    smtp: {
      host: "smtp.example.com",
      port: 465,
      secure: true,
      user: "mailer",
      pass: "password",
      from: "sender@example.com",
    },
  });
  assert.equal(options.secure, true);
  assert.equal(options.requireTLS, false);
  assert.equal(tls.enabled, true);
  assert.throws(
    () => createMailer({ production: true, mailTransport: {} }),
    /forbidden/,
  );
});

test("encrypted outbox retries at most three times, expires, and cancels revoked challenges", async (t) => {
  const { default: Database } = await import("better-sqlite3");
  const { initializeAuthTables } = await import("../session.mjs");
  const { createMailOutbox } = await import("../mail.mjs");
  const { createCipher } = await import("../security.mjs");
  const db = new Database(":memory:");
  t.after(() => db.close());
  initializeAuthTables(db);
  let time = new Date("2026-11-06T00:00:00Z"),
    attempts = 0;
  const audits = [];
  const ctx = { db, now: () => time, audit: (...args) => audits.push(args) },
    cipher = createCipher("encryption-key-32-bytes-for-tests-only");
  db.prepare(
    "INSERT INTO users(id,email,name,role,status,created_at,updated_at) VALUES('user','user@example.com','User','user','active',?,?)",
  ).run(time.toISOString(), time.toISOString());
  const add = (id) => {
    db.prepare(
      "INSERT INTO challenges(id,user_id,purpose,code_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)",
    ).run(
      id,
      "user",
      "login",
      "hashed",
      new Date(+time + 600000).toISOString(),
      time.toISOString(),
    );
  };
  const mailer = {
    send: async () => {
      attempts++;
      throw new Error("secret provider failure");
    },
  };
  const outbox = createMailOutbox(ctx, mailer, cipher);
  add("first");
  outbox.enqueue(
    "first",
    { email: "user@example.com", code: "123456", purpose: "login" },
    new Date(+time + 600000).toISOString(),
  );
  const row = db.prepare("SELECT * FROM mail_outbox").get();
  assert.equal(JSON.stringify(row).includes("123456"), false);
  assert.equal(JSON.stringify(row).includes("user@example.com"), false);
  await outbox.flush();
  assert.equal(attempts, 1);
  await outbox.flush();
  assert.equal(attempts, 1);
  time = new Date(+time + 60000);
  await outbox.flush();
  time = new Date(+time + 60000);
  await outbox.flush();
  assert.equal(attempts, 3);
  assert.equal(
    db.prepare("SELECT status FROM mail_outbox").get().status,
    "failed",
  );
  assert.equal(
    db.prepare("SELECT encrypted_payload FROM mail_outbox").get()
      .encrypted_payload,
    null,
  );
  time = new Date(+time + 60000);
  await outbox.flush();
  assert.equal(attempts, 3);
  assert.equal(
    JSON.stringify(audits).includes("secret provider failure"),
    false,
  );
  add("cancelled");
  outbox.enqueue(
    "cancelled",
    { email: "user@example.com", code: "654321", purpose: "login" },
    new Date(+time + 600000).toISOString(),
  );
  db.prepare("UPDATE challenges SET used=1 WHERE id='cancelled'").run();
  await outbox.flush();
  assert.equal(
    db.prepare("SELECT status FROM mail_outbox WHERE id='cancelled'").get()
      .status,
    "cancelled",
  );
  assert.equal(attempts, 3);
  add("expired");
  outbox.enqueue(
    "expired",
    { email: "user@example.com", code: "654321", purpose: "login" },
    new Date(+time + 600000).toISOString(),
  );
  time = new Date(+time + 600001);
  await outbox.flush();
  assert.equal(db.prepare("SELECT count(*) n FROM mail_outbox").get().n, 0);
});

test("outbox survives restart and concurrent flushes cannot duplicate a send", async (t) => {
  const { default: Database } = await import("better-sqlite3");
  const { initializeAuthTables } = await import("../session.mjs");
  const { createMailOutbox } = await import("../mail.mjs");
  const { createCipher } = await import("../security.mjs");
  const db = new Database(":memory:");
  t.after(() => db.close());
  initializeAuthTables(db);
  const time = new Date(),
    expires = new Date(+time + 600000).toISOString();
  db.prepare(
    "INSERT INTO users(id,email,name,status,created_at,updated_at) VALUES('user','user@example.com','User','active',?,?)",
  ).run(time.toISOString(), time.toISOString());
  db.prepare(
    "INSERT INTO challenges(id,user_id,purpose,code_hash,expires_at,created_at) VALUES('code','user','login','hashed',?,?)",
  ).run(expires, time.toISOString());
  const ctx = { db, now: () => time, audit() {} },
    cipher = createCipher("encryption-key-32-bytes-for-tests-only");
  let sent = 0,
    finish;
  const mailer = {
    send: () => {
      sent++;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  };
  const previous = createMailOutbox(ctx, mailer, cipher);
  previous.enqueue(
    "code",
    { email: "user@example.com", code: "123456", purpose: "login" },
    expires,
  );
  db.prepare("UPDATE mail_outbox SET status='sending',attempts=1").run();
  const restored = createMailOutbox(ctx, mailer, cipher),
    one = restored.flush(),
    two = restored.flush();
  assert.equal(one, two);
  assert.equal(sent, 1);
  finish();
  await one;
  assert.equal(
    db.prepare("SELECT status FROM mail_outbox").get().status,
    "sent",
  );
  assert.equal(
    db.prepare("SELECT encrypted_payload FROM mail_outbox").get()
      .encrypted_payload,
    null,
  );
  await restored.close();
});

test("in-flight delivery completion cannot resurrect an administrator-cancelled code", async (t) => {
  const { default: Database } = await import("better-sqlite3");
  const { initializeAuthTables } = await import("../session.mjs");
  const { createMailOutbox } = await import("../mail.mjs");
  const { createCipher } = await import("../security.mjs");
  for (const outcome of ["failure", "success"])
    await t.test(outcome, async (child) => {
      const db = new Database(":memory:");
      child.after(() => db.close());
      initializeAuthTables(db);
      const time = new Date(),
        expires = new Date(+time + 600000).toISOString();
      db.prepare(
        "INSERT INTO users(id,email,name,status,created_at,updated_at) VALUES('user','user@example.com','User','active',?,?)",
      ).run(time.toISOString(), time.toISOString());
      db.prepare(
        "INSERT INTO challenges(id,user_id,purpose,code_hash,expires_at,created_at) VALUES('code','user','login','hashed',?,?)",
      ).run(expires, time.toISOString());
      let complete;
      const mailer = {
        send: () =>
          new Promise((resolve, reject) => {
            complete = () =>
              outcome === "failure"
                ? reject(new Error("SMTP interrupted"))
                : resolve();
          }),
      };
      const outbox = createMailOutbox(
        { db, now: () => time, audit() {} },
        mailer,
        createCipher("encryption-key-32-bytes-for-tests-only"),
      );
      outbox.enqueue(
        "code",
        { email: "user@example.com", code: "123456", purpose: "login" },
        expires,
      );
      const delivering = outbox.flush();
      assert.equal(
        db.prepare("SELECT status FROM mail_outbox").get().status,
        "sending",
      );
      db.transaction(() => {
        db.prepare(
          "UPDATE mail_outbox SET status='cancelled',encrypted_payload=NULL WHERE challenge_id='code'",
        ).run();
        db.prepare("DELETE FROM challenges WHERE id='code'").run();
      })();
      complete();
      await delivering;
      assert.deepEqual(
        db.prepare("SELECT status,encrypted_payload FROM mail_outbox").get(),
        { status: "cancelled", encrypted_payload: null },
      );
    });
});

test("in-flight delivery failure cancels a challenge revoked while SMTP was pending", async (t) => {
  const { default: Database } = await import("better-sqlite3");
  const { initializeAuthTables } = await import("../session.mjs");
  const { createMailOutbox } = await import("../mail.mjs");
  const { createCipher } = await import("../security.mjs");
  const db = new Database(":memory:");
  t.after(() => db.close());
  initializeAuthTables(db);
  const time = new Date(),
    expires = new Date(+time + 600000).toISOString();
  db.prepare(
    "INSERT INTO users(id,email,name,status,created_at,updated_at) VALUES('user','user@example.com','User','active',?,?)",
  ).run(time.toISOString(), time.toISOString());
  db.prepare(
    "INSERT INTO challenges(id,user_id,purpose,code_hash,expires_at,created_at) VALUES('code','user','login','hashed',?,?)",
  ).run(expires, time.toISOString());
  let reject;
  const outbox = createMailOutbox(
    { db, now: () => time, audit() {} },
    {
      send: () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    },
    createCipher("encryption-key-32-bytes-for-tests-only"),
  );
  outbox.enqueue(
    "code",
    { email: "user@example.com", code: "123456", purpose: "login" },
    expires,
  );
  const delivery = outbox.flush();
  db.prepare("UPDATE challenges SET used=1 WHERE id='code'").run();
  reject(new Error("SMTP interrupted"));
  await delivery;
  assert.deepEqual(
    db.prepare("SELECT status,encrypted_payload FROM mail_outbox").get(),
    { status: "cancelled", encrypted_payload: null },
  );
});
