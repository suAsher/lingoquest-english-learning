import { z } from "zod";
import { HttpError } from "./errors.mjs";
import { randomInt, randomUUID } from "node:crypto";
import { digest, token } from "./security.mjs";
import {
  accountSchema,
  invalidAuth,
  nameSchema,
  parse,
  passwordSchema,
  usernameSchema,
} from "./auth.mjs";

const TICKET_MS = 10 * 60000;
const CODE2SESSION = "https://api.weixin.qq.com/sns/jscode2session";

/**
 * WeChat's own security check signs in by itself right after every version sent for review, and
 * names itself in the user agent. Only this mark is kept, so that the owner can tell those
 * accounts from people.
 */
export const REVIEWER = "wechat-review";
const visitor = (req) =>
  /Tencent Security Team/i.test(String(req.headers["user-agent"] ?? ""))
    ? { client: REVIEWER }
    : {};

/**
 * WeChat sign-in for the mini program. A WeChat identity is only a shortcut to an account that
 * also has an account name and password, so the same learner can sign in on the web too.
 * First visit: wx.login code → openid → a short ticket, which the learner then spends on
 * "bind an existing account" or "create an account".
 */
export function registerWechatRoutes(app, ctx, tools) {
  const { db, config, now } = ctx;
  const {
    sessions,
    rate,
    authRate,
    checkPassword,
    checkMfa,
    userById,
    userByAccount,
    createAccount,
    ok,
  } = tools;
  db.exec(`CREATE TABLE IF NOT EXISTS wechat_identities (
    openid TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE REFERENCES users(id), created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS wechat_tickets (
    ticket_hash TEXT PRIMARY KEY, openid TEXT NOT NULL, expires_at TEXT NOT NULL
  );`);
  const unavailable = () =>
    new HttpError(
      503,
      "WECHAT_UNAVAILABLE",
      "微信登录暂未开通，请用账号密码登录。",
    );
  const miniProgramOnly = (req) => {
    if (!config.wechat) throw unavailable();
    if (req.lingoquestClient !== "miniprogram")
      throw new HttpError(400, "WECHAT_CLIENT", "微信登录只能在小程序里使用。");
  };
  const fetchImpl = ctx.wechatFetch ?? fetch;

  async function openidOf(code) {
    const url = new URL(CODE2SESSION);
    url.search = new URLSearchParams({
      appid: config.wechat.appId,
      secret: config.wechat.secret,
      js_code: code,
      grant_type: "authorization_code",
    }).toString();
    let payload;
    try {
      const response = await fetchImpl(url.href, {
        redirect: "error",
        signal: AbortSignal.timeout(8000),
      });
      payload = await response.json();
    } catch {
      throw new HttpError(
        503,
        "WECHAT_UNAVAILABLE",
        "暂时连不上微信，请稍后重试。",
      );
    }
    // The session key is never stored or returned: nothing here decrypts WeChat data.
    if (
      typeof payload?.openid !== "string" ||
      !/^[\w-]{6,64}$/.test(payload.openid)
    ) {
      // Logs WeChat's error number only: a wrong secret and an expired code look alike to learners.
      console.warn(`wechat code2session errcode=${Number(payload?.errcode)}`);
      throw new HttpError(400, "WECHAT_CODE", "微信登录没有成功，请再点一次。");
    }
    return payload.openid;
  }
  const linkedUser = (openid) => {
    const row = db
      .prepare("SELECT user_id FROM wechat_identities WHERE openid=?")
      .get(openid);
    return row ? userById(row.user_id) : null;
  };
  function spendTicket(ticket) {
    db.prepare("DELETE FROM wechat_tickets WHERE expires_at<=?").run(
      now().toISOString(),
    );
    const row = db
      .prepare(
        "SELECT * FROM wechat_tickets WHERE ticket_hash=? AND expires_at>?",
      )
      .get(digest(ticket), now().toISOString());
    if (!row)
      throw new HttpError(
        400,
        "WECHAT_TICKET",
        "微信登录已过期，请重新点“微信登录”。",
      );
    return row;
  }
  function link(openid, userId, ticketHash) {
    if (linkedUser(openid))
      throw new HttpError(409, "WECHAT_LINKED", "这个微信已经绑定了别的账号。");
    if (
      db.prepare("SELECT 1 FROM wechat_identities WHERE user_id=?").get(userId)
    )
      throw new HttpError(
        409,
        "ACCOUNT_LINKED",
        "这个账号已经绑定了另一个微信。",
      );
    db.prepare(
      "INSERT INTO wechat_identities(openid,user_id,created_at) VALUES(?,?,?)",
    ).run(openid, userId, now().toISOString());
    db.prepare("DELETE FROM wechat_tickets WHERE ticket_hash=?").run(
      ticketHash,
    );
  }

  app.post("/api/auth/wechat/login", async (req, reply) => {
    miniProgramOnly(req);
    const input = parse(
      z.object({ code: z.string().min(8).max(128) }),
      req.body,
    );
    rate(`wechat:ip:${req.ip}`, 30);
    const openid = await openidOf(input.code);
    const user = linkedUser(openid);
    if (user) {
      // WeChat has already shown whose account this is, so the reason can be given.
      if (user.status !== "active")
        throw new HttpError(
          403,
          "ACCOUNT_UNAVAILABLE",
          user.status === "pending"
            ? "这个账号正在重设登录，请先用管理员给你的邀请设置密码。"
            : "这个账号已停用，请联系管理员。",
        );
      ctx.audit?.(user.id, "auth.wechat_login", user.id, visitor(req));
      return ok({ linked: true, ...sessions.issue(user, reply) });
    }
    const ticket = token();
    db.prepare(
      "INSERT INTO wechat_tickets(ticket_hash,openid,expires_at) VALUES(?,?,?)",
    ).run(digest(ticket), openid, new Date(+now() + TICKET_MS).toISOString());
    return ok({ linked: false, ticket });
  });

  app.post("/api/auth/wechat/bind", async (req, reply) => {
    miniProgramOnly(req);
    const input = parse(
      z.object({
        ticket: z.string().min(20).max(128),
        account: accountSchema,
        password: z.string().max(128),
        totp: z.string().max(16).optional(),
        recoveryCode: z.string().max(64).optional(),
      }),
      req.body,
    );
    authRate(req, input.account);
    const user = userByAccount(input.account);
    await checkPassword(user, input.password);
    return db.transaction(() => {
      const ticket = spendTicket(input.ticket);
      const fresh = userById(user.id);
      if (
        fresh.status !== "active" ||
        fresh.password_hash !== user.password_hash
      )
        throw invalidAuth();
      const verified = checkMfa(fresh, input);
      link(ticket.openid, fresh.id, ticket.ticket_hash);
      ctx.audit?.(fresh.id, "auth.wechat_bound", fresh.id, {});
      return ok({
        linked: true,
        ...sessions.issue(fresh, reply, {
          recent: verified || fresh.role !== "user",
        }),
      });
    })();
  });

  app.post("/api/auth/wechat/register", async (req, reply) => {
    miniProgramOnly(req);
    if (!config.registrationEnabled)
      throw new HttpError(403, "REGISTRATION_DISABLED", "暂未开放注册。");
    const input = parse(
      z
        .object({
          ticket: z.string().min(20).max(128),
          username: usernameSchema.optional(),
          name: nameSchema.optional(),
          password: passwordSchema.optional(),
        })
        .refine((value) => Boolean(value.username) === Boolean(value.password)),
      req.body,
    );
    // Fail early on a stale ticket before the expensive password hash.
    const { openid } = spendTicket(input.ticket);
    if (!input.username) return ok(quickAccount(req, reply, input, openid));
    const { id, resetCode } = await createAccount(req, input, (userId) => {
      const ticket = spendTicket(input.ticket);
      if (ticket.openid !== openid) throw invalidAuth();
      link(openid, userId, ticket.ticket_hash);
    });
    return ok({
      linked: true,
      ...sessions.issue(userById(id), reply),
      resetCode,
    });
  });

  /**
   * One tap: an account with a generated name and no password, so WeChat is its only way in
   * until the learner sets a web password on the "我的" page.
   */
  function quickAccount(req, reply, input, openid) {
    rate(`signup:ip:${req.ip}`, 20, 3600000);
    const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    return db.transaction(() => {
      const ticket = spendTicket(input.ticket);
      if (ticket.openid !== openid) throw invalidAuth();
      let username;
      for (let attempt = 0; attempt < 5 && !username; attempt += 1) {
        const candidate = `wx_${Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join("")}`;
        if (!userByAccount(candidate)) username = candidate;
      }
      if (!username) throw new HttpError(503, "USERNAME_BUSY", "请稍后重试。");
      const id = randomUUID(),
        stamp = now().toISOString();
      db.prepare(
        "INSERT INTO users(id,username,name,role,status,created_at,updated_at) VALUES(?,?,?,'user','active',?,?)",
      ).run(id, username, input.name ?? "微信学习者", stamp, stamp);
      link(openid, id, ticket.ticket_hash);
      ctx.audit?.(id, "auth.register_wechat", id, visitor(req));
      return {
        linked: true,
        created: true,
        ...sessions.issue(userById(id), reply),
      };
    })();
  }

  // A learner signed in with account and password links the WeChat they are using now.
  app.post("/api/me/wechat/bind", async (req) => {
    miniProgramOnly(req);
    const user = sessions.requireUser(req);
    const input = parse(
      z.object({ code: z.string().min(8).max(128) }),
      req.body,
    );
    rate(`wechat:bind:${user.id}`, 10, 3600000);
    const openid = await openidOf(input.code);
    db.transaction(() => {
      const holder = linkedUser(openid);
      if (holder?.id === user.id) return;
      if (holder)
        throw new HttpError(
          409,
          "WECHAT_LINKED",
          "这个微信已经有自己的账号（可能是之前一键登录建的）。请先在那个账号里解除绑定。",
        );
      link(openid, user.id, null);
      ctx.audit?.(user.id, "auth.wechat_bound", user.id, {});
    })();
    return ok({ available: true, bound: true });
  });

  app.get("/api/me/wechat", (req) => {
    const user = sessions.requireUser(req);
    return ok({
      available: Boolean(config.wechat),
      bound: Boolean(
        db
          .prepare("SELECT 1 FROM wechat_identities WHERE user_id=?")
          .get(user.id),
      ),
    });
  });

  app.delete("/api/me/wechat", (req) => {
    const user = sessions.requireUser(req);
    rate(`wechat:unbind:${user.id}`, 10, 3600000);
    if (!user.password_hash)
      throw new HttpError(
        409,
        "PASSWORD_REQUIRED",
        "这个账号只能用微信登录，请先设置网页登录密码再解除绑定。",
      );
    db.prepare("DELETE FROM wechat_identities WHERE user_id=?").run(user.id);
    ctx.audit?.(user.id, "auth.wechat_unbound", user.id, {});
    return ok({ bound: false });
  });
}
