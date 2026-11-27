import { createHmac, randomUUID } from "node:crypto";
import { HttpError } from "./errors.mjs";

const capability = {
  locale: "en-US",
  maxSeconds: 30,
  maxReferenceChars: 500,
  maxWords: 60,
};
const quotaError = () =>
  new HttpError(
    429,
    "PRONUNCIATION_QUOTA",
    "本日或本月跟读校验次数已达使用上限，请下次再来练习。",
  );

/** Only HMAC fingerprints and metering persist; idempotency window is 90 days. */
export function createPronunciationStore(ctx) {
  const { db, config, now } = ctx;
  const limits = config.pronunciation ?? {
    enabled: false,
    monthlySeconds: 14400,
    userDailyRequests: 60,
  };
  const provider = limits.provider ?? "azure";
  const consentVersion = `${provider}-pronunciation-v1`;
  db.exec(`CREATE TABLE IF NOT EXISTS pronunciation_usage (
    user_id TEXT NOT NULL REFERENCES users(id), request_id TEXT NOT NULL,
    request_hash TEXT NOT NULL, seconds INTEGER NOT NULL, created_at TEXT NOT NULL,
    PRIMARY KEY(user_id,request_id)
  ); CREATE INDEX IF NOT EXISTS pronunciation_usage_day ON pronunciation_usage(user_id,created_at);
  CREATE TABLE IF NOT EXISTS pronunciation_totals (month TEXT PRIMARY KEY, seconds INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS pronunciation_lock (id INTEGER PRIMARY KEY CHECK(id=1), token TEXT NOT NULL, expires_at TEXT NOT NULL);`);

  function prune() {
    db.prepare("DELETE FROM pronunciation_usage WHERE created_at<?").run(
      new Date(+now() - 90 * 86400000).toISOString(),
    );
    db.prepare("DELETE FROM pronunciation_totals WHERE month<?").run(
      new Date(+now() - 400 * 86400000).toISOString().slice(0, 7),
    );
    db.prepare("DELETE FROM pronunciation_lock WHERE expires_at<=?").run(
      now().toISOString(),
    );
  }
  function available(userId, seconds = 1) {
    const stamp = now().toISOString();
    const total = db
      .prepare("SELECT seconds FROM pronunciation_totals WHERE month=?")
      .get(stamp.slice(0, 7));
    const count = db
      .prepare(
        "SELECT count(*) n FROM pronunciation_usage WHERE user_id=? AND created_at>=?",
      )
      .get(userId, `${stamp.slice(0, 10)}T00:00:00.000Z`).n;
    return (
      (total?.seconds ?? 0) + seconds <= limits.monthlySeconds &&
      count < limits.userDailyRequests
    );
  }
  function capabilities(userId) {
    prune();
    const reason = !limits.enabled
      ? "not_configured"
      : available(userId)
        ? null
        : "quota_reached";
    return {
      ...capability,
      provider,
      consentVersion,
      enabled: reason === null,
      reason,
    };
  }
  const reserve = db.transaction((userId, input) => {
    prune();
    const fingerprint = createHmac("sha256", config.sessionSecret)
      .update(JSON.stringify([input.referenceText, input.kind, consentVersion]))
      .update(input.audio)
      .digest("hex");
    const previous = db
      .prepare(
        "SELECT request_hash FROM pronunciation_usage WHERE user_id=? AND request_id=?",
      )
      .get(userId, input.requestId);
    if (previous)
      throw new HttpError(
        409,
        previous.request_hash === fingerprint
          ? "PRONUNCIATION_ALREADY_SUBMITTED"
          : "PRONUNCIATION_REQUEST_CONFLICT",
        "本次请求已提交或内容已经变化。不会重复调用评测，请重新录制后再试。",
      );
    if (!available(userId, input.seconds)) throw quotaError();
    if (db.prepare("SELECT 1 FROM pronunciation_lock WHERE id=1").get())
      throw new HttpError(
        429,
        "PRONUNCIATION_BUSY",
        "评测正在处理中，请稍后再试。",
      );
    const stamp = now().toISOString(),
      lease = randomUUID();
    db.prepare(
      "INSERT INTO pronunciation_usage(user_id,request_id,request_hash,seconds,created_at) VALUES(?,?,?,?,?)",
    ).run(userId, input.requestId, fingerprint, input.seconds, stamp);
    db.prepare(
      "INSERT INTO pronunciation_totals(month,seconds) VALUES(?,?) ON CONFLICT(month) DO UPDATE SET seconds=seconds+excluded.seconds",
    ).run(stamp.slice(0, 7), input.seconds);
    db.prepare(
      "INSERT INTO pronunciation_lock(id,token,expires_at) VALUES(1,?,?)",
    ).run(lease, new Date(+now() + 70000).toISOString());
    return lease;
  });
  const release = (lease) =>
    db.prepare("DELETE FROM pronunciation_lock WHERE token=?").run(lease);
  return {
    capabilities,
    reserve: (...args) => reserve.immediate(...args),
    release,
  };
}
