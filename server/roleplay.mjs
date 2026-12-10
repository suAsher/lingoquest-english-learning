import { createHash, createHmac, randomUUID } from "node:crypto";
import { HttpError } from "./errors.mjs";
import { createCipher } from "./security.mjs";
import { createRateLimiter } from "./session.mjs";
import {
  MAX_TURN_CHARS,
  MAX_USER_TURNS,
  ROLEPLAY_CONSENT_VERSION,
  ROLEPLAY_UUID,
  findScenario,
  initialObjectives,
  mergeObjectives,
  normalizeCards,
  normalizeSource,
  normalizeTurnText,
  sanitizeDebrief,
} from "./runtime/roleplay-validator.mjs";
import {
  buildDebriefMessages,
  buildTurnMessages,
  chatCompletion,
  parseDebriefResult,
  parseTurnResult,
} from "./roleplay-llm.mjs";

const RETENTION_DAYS = 30;
const MAX_SESSIONS = 50;
const LOCK_MS = 70_000;
const invalid = (message = "对练请求无效，请刷新后重试。") =>
  new HttpError(400, "INVALID_ROLEPLAY", message);
const missing = () =>
  new HttpError(404, "ROLEPLAY_NOT_FOUND", "这次对练不存在或已删除。");
const notConfigured = () =>
  new HttpError(
    503,
    "ROLEPLAY_NOT_CONFIGURED",
    "AI 对话尚未开通，目前可以继续使用其他练习。",
  );
const busy = () =>
  new HttpError(409, "ROLEPLAY_BUSY", "上一条回复还在处理中，请稍候。");

function body(value, keys) {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw invalid();
  return value;
}
function uuid(value) {
  if (typeof value !== "string" || !ROLEPLAY_UUID.test(value)) throw invalid();
  return value;
}
function revisionOf(value, min = 1) {
  if (!Number.isSafeInteger(value) || value < min) throw invalid();
  return value;
}
function guard(fn) {
  try {
    return fn();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw invalid(error instanceof Error ? error.message : undefined);
  }
}

/** Conversation text is encrypted at rest and every query binds the owner. */
export function createRoleplayStore(ctx) {
  const { db, config, now } = ctx;
  const limits = config.roleplay ?? {
    enabled: false,
    userDailyTurns: 80,
    monthlyTokens: 3_000_000,
  };
  const cipher = createCipher(config.encryptionKey, "LingoQuest:roleplay:v1");
  db.exec(`CREATE TABLE IF NOT EXISTS roleplay_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL, request_hash TEXT NOT NULL,
    scenario_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('active','finished')),
    revision INTEGER NOT NULL CHECK(revision >= 1),
    user_turns INTEGER NOT NULL DEFAULT 0,
    content TEXT NOT NULL,
    pending_request TEXT, pending_until TEXT,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    UNIQUE(user_id,request_id)
  ); CREATE INDEX IF NOT EXISTS roleplay_sessions_user ON roleplay_sessions(user_id,updated_at DESC);
  CREATE TABLE IF NOT EXISTS roleplay_usage (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL, request_hash TEXT NOT NULL,
    session_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('turn','finish')),
    tokens INTEGER NOT NULL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    PRIMARY KEY(user_id,request_id)
  ); CREATE INDEX IF NOT EXISTS roleplay_usage_day ON roleplay_usage(user_id,created_at);
  CREATE TABLE IF NOT EXISTS roleplay_totals (month TEXT PRIMARY KEY, tokens INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS roleplay_cards (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision >= 1),
    content_json TEXT NOT NULL, updated_at TEXT NOT NULL
  );`);

  const stamp = () => now().toISOString();
  const dayStart = () => `${stamp().slice(0, 10)}T00:00:00.000Z`;
  function prune() {
    db.prepare("DELETE FROM roleplay_sessions WHERE updated_at<?").run(
      new Date(+now() - RETENTION_DAYS * 86400000).toISOString(),
    );
    db.prepare("DELETE FROM roleplay_usage WHERE created_at<?").run(
      new Date(+now() - 90 * 86400000).toISOString(),
    );
    db.prepare("DELETE FROM roleplay_totals WHERE month<?").run(
      new Date(+now() - 400 * 86400000).toISOString().slice(0, 7),
    );
  }
  const row = (userId, id) =>
    db
      .prepare("SELECT * FROM roleplay_sessions WHERE user_id=? AND id=?")
      .get(userId, id);
  // Ciphertext from an old encryption key can never be read again; drop it
  // instead of failing every request that touches it.
  const content = (record) => {
    try {
      return JSON.parse(cipher.decrypt(record.content));
    } catch {
      db.prepare("DELETE FROM roleplay_sessions WHERE id=? AND user_id=?").run(
        record.id,
        record.user_id,
      );
      ctx.audit?.(record.user_id, "roleplay.unreadable", record.id, {});
      throw new HttpError(
        410,
        "ROLEPLAY_UNREADABLE",
        "这次对练记录已无法读取，已从列表中移除。",
      );
    }
  };
  const document = (record) => ({
    id: record.id,
    scenarioId: record.scenario_id,
    status: record.status,
    ...content(record),
    revision: record.revision,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  });
  const usedToday = (userId) =>
    db
      .prepare(
        "SELECT count(*) n FROM roleplay_usage WHERE user_id=? AND created_at>=?",
      )
      .get(userId, dayStart()).n;
  const monthTokens = () =>
    db
      .prepare("SELECT tokens FROM roleplay_totals WHERE month=?")
      .get(stamp().slice(0, 7))?.tokens ?? 0;
  const fingerprint = (parts) =>
    createHmac("sha256", config.sessionSecret)
      .update(JSON.stringify(parts))
      .digest("hex");

  function capabilities(userId) {
    prune();
    const remaining = Math.max(0, limits.userDailyTurns - usedToday(userId));
    const reason = !limits.enabled
      ? "not_configured"
      : remaining === 0 || monthTokens() >= limits.monthlyTokens
        ? "quota_reached"
        : null;
    return {
      enabled: reason === null,
      reason,
      remainingTurns: limits.enabled ? remaining : 0,
      dailyTurns: limits.userDailyTurns,
      consentVersion: ROLEPLAY_CONSENT_VERSION,
      maxUserTurns: MAX_USER_TURNS,
      maxTurnChars: MAX_TURN_CHARS,
    };
  }

  const list = (userId) => {
    prune();
    return db
      .prepare(
        "SELECT id,scenario_id,status,user_turns,created_at,updated_at FROM roleplay_sessions WHERE user_id=? ORDER BY updated_at DESC,rowid DESC LIMIT 20",
      )
      .all(userId)
      .map((item) => ({
        id: item.id,
        scenarioId: item.scenario_id,
        status: item.status,
        userTurns: item.user_turns,
        createdAt: item.created_at,
        updatedAt: item.updated_at,
      }));
  };

  function get(userId, id) {
    prune();
    const saved = row(userId, uuid(id));
    if (!saved) throw missing();
    return document(saved);
  }

  const create = db.transaction((userId, requestId, scenarioId) => {
    prune();
    const scenario = findScenario(scenarioId);
    if (!scenario) throw invalid("请选择一个对练场景。");
    const hash = createHash("sha256").update(scenario.id).digest("hex");
    const existing = db
      .prepare(
        "SELECT * FROM roleplay_sessions WHERE user_id=? AND request_id=?",
      )
      .get(userId, requestId);
    if (existing) {
      if (existing.request_hash !== hash)
        throw new HttpError(
          409,
          "ROLEPLAY_REQUEST_CONFLICT",
          "这次请求内容已经变化，请重新开始。",
        );
      return document(existing);
    }
    const id = randomUUID(),
      at = stamp();
    const initial = {
      turns: [
        { id: randomUUID(), role: "partner", text: scenario.starterEn, at },
      ],
      objectives: initialObjectives(scenario.objectives.map((item) => item.id)),
      debrief: null,
    };
    db.prepare(
      "INSERT INTO roleplay_sessions(id,user_id,request_id,request_hash,scenario_id,status,revision,user_turns,content,created_at,updated_at) VALUES(?,?,?,?,?,'active',1,0,?,?,?)",
    ).run(
      id,
      userId,
      requestId,
      hash,
      scenario.id,
      cipher.encrypt(JSON.stringify(initial)),
      at,
      at,
    );
    db.prepare(
      `DELETE FROM roleplay_sessions WHERE user_id=? AND rowid IN (
        SELECT rowid FROM roleplay_sessions WHERE user_id=? ORDER BY updated_at DESC,rowid DESC LIMIT -1 OFFSET ?
      )`,
    ).run(userId, userId, MAX_SESSIONS);
    ctx.audit?.(userId, "roleplay.create", id, { scenario: scenario.id });
    return document(row(userId, id));
  });

  /** Reserves one model call: idempotency, revision, turn limit, lock and quota. */
  const reserve = db.transaction((userId, input) => {
    prune();
    const saved = row(userId, input.sessionId);
    if (!saved) throw missing();
    const hash = fingerprint(input.parts);
    const previous = db
      .prepare(
        "SELECT request_hash,completed FROM roleplay_usage WHERE user_id=? AND request_id=?",
      )
      .get(userId, input.requestId);
    if (previous) {
      if (previous.request_hash !== hash)
        throw new HttpError(
          409,
          "ROLEPLAY_REQUEST_CONFLICT",
          "这次请求内容已经变化，请刷新后重试。",
        );
      if (previous.completed) return { replay: true, session: saved };
      throw busy();
    }
    if (input.kind === "finish" && saved.status === "finished")
      return { replay: true, session: saved };
    if (saved.status !== "active")
      throw new HttpError(409, "ROLEPLAY_FINISHED", "这次对练已经结束。");
    if (saved.revision !== input.expectedRevision)
      throw new HttpError(
        409,
        "ROLEPLAY_CONFLICT",
        "对练已在其他页面更新，请刷新后继续。",
      );
    if (input.kind === "turn" && saved.user_turns >= MAX_USER_TURNS)
      throw new HttpError(
        409,
        "ROLEPLAY_TURN_LIMIT",
        `已达到 ${MAX_USER_TURNS} 轮，请结束并查看建议。`,
      );
    if (input.kind === "finish" && saved.user_turns < 1)
      throw invalid("至少回复一次，才能生成建议。");
    if (saved.pending_request && saved.pending_until > stamp()) throw busy();
    if (
      usedToday(userId) >= limits.userDailyTurns ||
      monthTokens() >= limits.monthlyTokens
    )
      throw new HttpError(
        429,
        "ROLEPLAY_QUOTA",
        "今天的对练次数已用完，明天再来练习吧。",
      );
    const at = stamp();
    db.prepare(
      "INSERT INTO roleplay_usage(user_id,request_id,request_hash,session_id,kind,created_at) VALUES(?,?,?,?,?,?)",
    ).run(userId, input.requestId, hash, saved.id, input.kind, at);
    db.prepare(
      "UPDATE roleplay_sessions SET pending_request=?,pending_until=? WHERE id=? AND user_id=?",
    ).run(
      input.requestId,
      new Date(+now() + LOCK_MS).toISOString(),
      saved.id,
      userId,
    );
    return { replay: false, session: saved };
  });

  const release = db.transaction((userId, sessionId, requestId) => {
    db.prepare(
      "DELETE FROM roleplay_usage WHERE user_id=? AND request_id=? AND completed=0",
    ).run(userId, requestId);
    db.prepare(
      "UPDATE roleplay_sessions SET pending_request=NULL,pending_until=NULL WHERE id=? AND user_id=? AND pending_request=?",
    ).run(sessionId, userId, requestId);
  });

  const commit = db.transaction(
    (userId, sessionId, requestId, tokens, apply) => {
      const saved = row(userId, sessionId);
      if (!saved) throw missing();
      if (saved.pending_request !== requestId) throw busy();
      const next = apply(content(saved), saved);
      db.prepare(
        `UPDATE roleplay_sessions SET content=?,status=?,user_turns=?,revision=revision+1,
       pending_request=NULL,pending_until=NULL,updated_at=? WHERE id=? AND user_id=?`,
      ).run(
        cipher.encrypt(JSON.stringify(next.content)),
        next.status,
        next.userTurns,
        stamp(),
        sessionId,
        userId,
      );
      db.prepare(
        "UPDATE roleplay_usage SET completed=1,tokens=? WHERE user_id=? AND request_id=?",
      ).run(tokens, userId, requestId);
      db.prepare(
        "INSERT INTO roleplay_totals(month,tokens) VALUES(?,?) ON CONFLICT(month) DO UPDATE SET tokens=tokens+excluded.tokens",
      ).run(stamp().slice(0, 7), tokens);
      return document(row(userId, sessionId));
    },
  );

  async function callModel(userId, input, messagesFor, apply, options) {
    const reserved = reserve.immediate(userId, input);
    if (reserved.replay) return document(row(userId, input.sessionId));
    const current = content(reserved.session);
    try {
      // An unusable answer (cut off, empty, not JSON) is usually a one-off: ask once more before
      // showing the learner an error. The reason, never the text, goes to the server log.
      let session,
        tokens = 0;
      for (let attempt = 1; !session; attempt++) {
        try {
          const result = await chatCompletion(
            limits,
            messagesFor(current),
            options,
          );
          tokens += result.tokens;
          // The spent tokens of a discarded attempt still count toward the budget.
          session = commit.immediate(
            userId,
            input.sessionId,
            input.requestId,
            tokens,
            (latest, saved) => apply(latest, saved, result.content),
          );
        } catch (error) {
          if (error?.code !== "ROLEPLAY_INVALID_RESULT" || attempt > 1)
            throw error;
          console.warn(
            `roleplay ${input.kind}: retrying after ${error.reason}`,
          );
        }
      }
      ctx.audit?.(userId, `roleplay.${input.kind}`, input.sessionId, {
        tokens,
      });
      return session;
    } catch (error) {
      if (error?.code === "ROLEPLAY_INVALID_RESULT")
        console.warn(`roleplay ${input.kind}: failed, ${error.reason}`);
      release(userId, input.sessionId, input.requestId);
      throw error;
    }
  }

  function turn(
    userId,
    sessionId,
    requestId,
    expectedRevision,
    text,
    source,
    options,
  ) {
    const saved = row(userId, sessionId);
    if (!saved) throw missing();
    const scenario = findScenario(saved.scenario_id);
    const ids = scenario.objectives.map((item) => item.id);
    const at = stamp();
    const userTurn = { id: randomUUID(), role: "user", text, source, at };
    return callModel(
      userId,
      {
        kind: "turn",
        sessionId,
        requestId,
        expectedRevision,
        parts: ["turn", sessionId, expectedRevision, text, source],
      },
      (current) => buildTurnMessages(scenario, [...current.turns, userTurn]),
      (latest, record, raw) => {
        const result = parseTurnResult(raw);
        return {
          status: "active",
          userTurns: record.user_turns + 1,
          content: {
            ...latest,
            turns: [
              ...latest.turns,
              userTurn,
              {
                id: randomUUID(),
                role: "partner",
                text: result.reply,
                at: stamp(),
              },
            ],
            objectives: mergeObjectives(
              latest.objectives,
              result.objectives,
              ids,
            ),
          },
        };
      },
      { ...options, timeoutMs: limits.turnTimeoutMs ?? 20000, maxTokens: 180 },
    );
  }

  function finish(userId, sessionId, requestId, expectedRevision, options) {
    const saved = row(userId, sessionId);
    if (!saved) throw missing();
    const scenario = findScenario(saved.scenario_id);
    const ids = scenario.objectives.map((item) => item.id);
    return callModel(
      userId,
      {
        kind: "finish",
        sessionId,
        requestId,
        expectedRevision,
        parts: ["finish", sessionId, expectedRevision],
      },
      (current) => buildDebriefMessages(scenario, current.turns),
      (latest, record, raw) => {
        const userTexts = latest.turns
          .filter((item) => item.role === "user")
          .map((item) => item.text);
        return {
          status: "finished",
          userTurns: record.user_turns,
          content: {
            ...latest,
            debrief: sanitizeDebrief(parseDebriefResult(raw), userTexts, ids),
          },
        };
      },
      {
        ...options,
        timeoutMs: limits.debriefTimeoutMs ?? 45000,
        maxTokens: 800,
      },
    );
  }

  const remove = db.transaction((userId, id) => {
    const result = db
      .prepare("DELETE FROM roleplay_sessions WHERE user_id=? AND id=?")
      .run(userId, uuid(id));
    if (!result.changes) throw missing();
    ctx.audit?.(userId, "roleplay.delete", id, {});
  });

  function cards(userId) {
    const saved = db
      .prepare("SELECT * FROM roleplay_cards WHERE user_id=?")
      .get(userId);
    return saved
      ? {
          cards: normalizeCards(JSON.parse(saved.content_json)),
          revision: saved.revision,
        }
      : { cards: [], revision: 0 };
  }
  const saveCards = db.transaction((userId, expectedRevision, value) => {
    const next = guard(() => normalizeCards(value));
    const saved = db
      .prepare("SELECT revision FROM roleplay_cards WHERE user_id=?")
      .get(userId);
    if ((saved?.revision ?? 0) !== expectedRevision)
      throw new HttpError(
        409,
        "ROLEPLAY_CARDS_CONFLICT",
        "表达卡已在其他页面更新，请刷新后再保存。",
      );
    const at = stamp();
    if (saved)
      db.prepare(
        "UPDATE roleplay_cards SET content_json=?,revision=revision+1,updated_at=? WHERE user_id=?",
      ).run(JSON.stringify(next), at, userId);
    else
      db.prepare(
        "INSERT INTO roleplay_cards(user_id,revision,content_json,updated_at) VALUES(?,1,?,?)",
      ).run(userId, JSON.stringify(next), at);
    return cards(userId);
  });

  return {
    capabilities,
    list,
    get,
    create: (...args) => create.immediate(...args),
    turn,
    finish,
    remove,
    cards,
    saveCards: (...args) => saveCards.immediate(...args),
  };
}

export function initializeRoleplay(app, ctx) {
  const store = createRoleplayStore(ctx);
  const rate = createRateLimiter(ctx);
  const ok = (data) => ({ success: true, data });
  const user = (request) => {
    const current = ctx.auth.requireUser(request);
    if (request.headers["x-account-id"] !== current.id)
      throw new HttpError(
        409,
        "ACCOUNT_CHANGED",
        "登录账号已变化，请刷新后重试。",
      );
    return current;
  };
  // The mini program only gets AI when the owner switches it on (platform review rules differ).
  // Development and trial builds may use AI for testing; the released version waits for the
  // owner's switch, which depends on the platform's AI category approval.
  const blockedHere = (req) =>
    req?.lingoquestClient === "miniprogram" &&
    !ctx.config.miniProgramAi &&
    !["develop", "trial"].includes(req.headers["x-lingoquest-mp-env"]);
  const enabled = (req) => {
    if (!ctx.config.roleplay?.enabled || blockedHere(req))
      throw notConfigured();
  };
  // A closed browser tab cancels the upstream call instead of spending tokens.
  async function cancellable(req, reply, run) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const close = () => {
      if (!reply.raw.writableFinished) abort();
    };
    req.raw.once("aborted", abort);
    reply.raw.once("close", close);
    try {
      return await run({
        fetchImpl: ctx.roleplayFetch,
        signal: controller.signal,
      });
    } finally {
      req.raw.removeListener("aborted", abort);
      reply.raw.removeListener("close", close);
    }
  }

  app.get("/api/me/roleplay/capabilities", (req) => {
    const caps = store.capabilities(user(req).id);
    return ok(
      blockedHere(req)
        ? {
            ...caps,
            enabled: false,
            reason: "not_configured",
            remainingTurns: 0,
          }
        : caps,
    );
  });
  app.get("/api/me/roleplay/sessions", (req) =>
    ok({ items: store.list(user(req).id) }),
  );
  app.get("/api/me/roleplay/sessions/:id", (req) =>
    ok(store.get(user(req).id, req.params.id)),
  );
  app.post("/api/me/roleplay/sessions", (req) => {
    const owner = user(req);
    enabled(req);
    const input = body(req.body, ["requestId", "scenarioId", "consentVersion"]);
    if (input.consentVersion !== ROLEPLAY_CONSENT_VERSION)
      throw new HttpError(
        400,
        "ROLEPLAY_CONSENT_REQUIRED",
        "请先阅读并同意对练文字的处理说明。",
      );
    rate(`roleplay:create:${owner.id}`, 30, 3600_000);
    return ok(store.create(owner.id, uuid(input.requestId), input.scenarioId));
  });
  app.post("/api/me/roleplay/sessions/:id/turns", async (req, reply) => {
    const owner = user(req);
    enabled(req);
    const input = body(req.body, [
      "requestId",
      "expectedRevision",
      "text",
      "source",
    ]);
    const text = guard(() => normalizeTurnText(input.text));
    const source = guard(() => normalizeSource(input.source));
    rate(`roleplay:model:${owner.id}`, 20, 60_000);
    return ok(
      await cancellable(req, reply, (options) =>
        store.turn(
          owner.id,
          uuid(req.params.id),
          uuid(input.requestId),
          revisionOf(input.expectedRevision),
          text,
          source,
          options,
        ),
      ),
    );
  });
  app.post("/api/me/roleplay/sessions/:id/finish", async (req, reply) => {
    const owner = user(req);
    enabled(req);
    const input = body(req.body, ["requestId", "expectedRevision"]);
    rate(`roleplay:model:${owner.id}`, 20, 60_000);
    return ok(
      await cancellable(req, reply, (options) =>
        store.finish(
          owner.id,
          uuid(req.params.id),
          uuid(input.requestId),
          revisionOf(input.expectedRevision),
          options,
        ),
      ),
    );
  });
  app.delete("/api/me/roleplay/sessions/:id", (req) => {
    store.remove(user(req).id, req.params.id);
    return ok({ deleted: true });
  });
  app.get("/api/me/roleplay/cards", (req) => ok(store.cards(user(req).id)));
  app.put("/api/me/roleplay/cards", { bodyLimit: 512 * 1024 }, (req) => {
    const owner = user(req);
    const input = body(req.body, ["expectedRevision", "cards"]);
    return ok(
      store.saveCards(
        owner.id,
        revisionOf(input.expectedRevision, 0),
        input.cards,
      ),
    );
  });
}
