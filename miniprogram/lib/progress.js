require("./polyfill");
const core = require("./core");
const api = require("./api");
const config = require("../config");

const GUEST = "lq.guest";
const PATH = "/api/me/progress";
const SIGN_IN = "登录状态已变化，请重新登录原账号同步。";
const STORAGE = "本机暂时无法保存，请勿退出。清理存储空间后重试。";
const NEWER = "请升级小程序后同步学习记录。";
const UPGRADE = "已保存在本机，云端版本暂不支持完整同步，请更新后重试。";
const PATIENCE = 1500;
/** A page may only note an answer. It is sent this long after the last one. */
const QUIET = 3000;
let active = null;
const isGuest = () => !api.session().token;

function readGuest() {
  const raw = wx.getStorageSync(GUEST);
  return raw ? core.parseProgress(raw) : core.createInitialProgress();
}

// A page keeps this handle, never a token in page data. Late callbacks cannot switch owners.
function open() {
  const { token, user } = api.session();
  const id = token ? user && user.id : "";
  if (token && !id) throw new Error(SIGN_IN);
  if (active && active.id === id && active.token === token) return active;
  const key = id && "lq.pending." + id;
  const queued = key && wx.getStorageSync(key);
  if (queued && !Array.isArray(queued.ops)) throw new Error("待同步记录无法读取，原记录已保留。");
  active = {
    id, token, key, ops: queued ? queued.ops : [], sent: queued && queued.sent,
    cloud: null, listeners: new Set(), flight: null, saveError: "", failures: 0,
  };
  reclaim(active);
  return active;
}

const setAside = (store) => "lq.rejected." + (store.id || "guest");

/** When this account and this phone last agreed. Only for the line on the 我的 page. */
const syncedKey = (id) => "lq.synced." + id;
function agreed(store) {
  if (!store.id || store.ops.length) return;
  store.at = Date.now();
  try {
    wx.setStorageSync(syncedKey(store.id), Date.now());
  } catch (error) {
    // Only the time would be missing.
  }
}
function syncState(store = open()) {
  const at = store.id ? store.at || Number(wx.getStorageSync(syncedKey(store.id))) || 0 : 0;
  return { at, waiting: store.ops.length, error: store.saveError, saving: Boolean(store.flight) };
}

/** Records an earlier version could not replay get another chance after an update. */
function reclaim(store) {
  const kept = wx.getStorageSync(setAside(store));
  if (!kept || !Array.isArray(kept.ops) || kept.version === config.version || store.sent) return;
  store.ops = [...kept.ops, ...store.ops];
  try {
    if (store.id) persist(store);
    wx.removeStorageSync(setAside(store));
  } catch (error) {
    // Both copies are still on the phone. The next start tries again.
  }
}

function check(store) {
  const { token, user } = api.session();
  if (active !== store || store.token !== token || (token && (!user || store.id !== user.id)))
    throw new Error(SIGN_IN);
}

function status(store) {
  // "waiting" is ordinary: saved here and about to be sent.
  return { saving: Boolean(store.flight), waiting: !store.flight && !store.saveError && store.ops.length > 0, pending: store.ops.length > 0 || Boolean(store.dirty), saveError: store.saveError };
}

function watch(store, callback) {
  store.listeners.add(callback);
  callback(status(store));
  return () => store.listeners.delete(callback);
}

function notify(store) {
  for (const callback of store.listeners) callback(status(store));
}

// Replay the original learning days and timestamps, even when retrying tomorrow.
function apply(progress, ops) {
  const next = { ...progress };
  for (const op of ops) {
    if (op.t === "listen") next.listen = core.applyListenEvent(next.listen, op.event, op.now);
    else if (op.t === "check") next.listen = core.recordCheck(next.listen, op.id, op.result, op.now);
    // The dialogue itself is not stored. The day counts, as it does on the web.
    // It joins the warm-ups: a day without a stored conversation is refused by every version.
    else if (op.t === "talk") next.starter = core.addPracticeDay(next.starter, op.day);
    else if (op.t === "reader") next.reader = core.applyReaderEvent(next.reader, op.event, op.now);
    else if (op.t === "starter") next.starter = core.applyStarterEvent(next.starter, op.event);
    else if (op.t === "evidence") next.evidence = core.applyEvidence(next.evidence, op.event, op.now);
    else if (op.t === "challenge") next.challenge = core.applyChallenge(next.challenge, op.event, op.now);
    else if (op.t === "route") next.route = core.applyRoute(next.route, op.event, op.now);
    else if (op.t === "focus") next.focus = core.applyFocus(next.focus, op.event, op.now);
    else if (op.t === "month") next.month = core.applyMonth(next.month, op.event);
    else if (op.t === "phrases") Object.assign(next, core.applyPhraseMerges(next, op.id, op.merges, op.now));
    else {
      const state = next.vocab || core.createVocabState();
      if (op.t === "intro") next.vocab = core.introduce(state, op.rank, op.day);
      else if (op.t === "known") next.vocab = core.markKnown(state, op.rank, op.day);
      else if (op.t === "answer") next.vocab = core.answer(state, op.rank, op.correct, op.day);
      else if (op.t === "saved") next.vocab = core.reviewSaved(state, op.key, op.ok, op.day);
      else if (op.t === "start") next.vocab = core.startFrom(state, op.rank);
      else if (op.t === "placement") next.vocab = core.recordPlacement(state, op.result);
      else if (op.t === "book") {
        if (op.value) next.vocab = core.saveToBook(state, op.rank, op.as, op.day, op.at);
        // Removals queued by an earlier version name no meaning and clear the whole word.
        else if ("as" in op) Object.assign(next, core.removeSaved({ vocab: state, listen: next.listen }, op.rank, op.as));
        else {
          next.vocab = state.book.includes(op.rank) ? core.toggleBook(state, op.rank, op.day) : state;
          if (next.listen) next.listen = core.removeWordReviews(next.listen, op.rank);
        }
      } else throw new Error(NEWER);
    }
  }
  return next;
}

const exact = (progress) => JSON.parse(core.serializeProgress(progress));

/** The record after these actions. Any that cannot be replayed are left out and named. */
function replay(base, ops) {
  try {
    return { progress: exact(apply(base, ops)), bad: [] };
  } catch (error) {
    if (error.message === NEWER) throw error;
  }
  let progress = base;
  const bad = [];
  for (const op of ops)
    try {
      progress = exact(apply(progress, [op]));
    } catch (error) {
      bad.push(op);
    }
  // Nothing fits when the record itself is the problem, and then nothing may be put aside.
  if (bad.length === ops.length) exact(base);
  return { progress, bad };
}

/** One damaged action must not hold back everything after it. It stays on the phone. */
function discard(store, bad) {
  if (!bad.length) return;
  const kept = wx.getStorageSync(setAside(store));
  const ops = [...((kept && kept.ops) || []), ...bad].slice(-200);
  wx.setStorageSync(setAside(store), { version: config.version, ops });
  store.ops = store.ops.filter((op) => !bad.includes(op));
}

function persist(store) {
  try {
    if (!store.id) {
      const { progress, bad } = replay(readGuest(), store.ops);
      discard(store, bad);
      wx.setStorageSync(GUEST, JSON.stringify(progress));
      store.ops = [];
    } else if (store.ops.length) {
      wx.setStorageSync(store.key, { ops: store.ops, sent: store.sent || null });
    } else wx.removeStorageSync(store.key);
    store.dirty = false;
  } catch (error) {
    store.dirty = true;
    throw new Error(STORAGE);
  }
}

// Write before the page advances. Upload batching never leaves answers only in page memory.
function record(store, ops) {
  try {
    check(store);
    const now = new Date().toISOString();
    store.ops.push(...ops.map((op) => ({ now, ...op })));
    persist(store);
    if (store.saveError === STORAGE) store.saveError = "";
  } catch (error) {
    store.saveError = error.message;
    notify(store);
    return false;
  }
  if (store.id && store.ops.length) soon(store);
  notify(store);
  return true;
}

function soon(store) {
  clearTimeout(store.quiet);
  store.quiet = setTimeout(() => active === store && store.ops.length && !store.flight && !store.saveError && retry(store), QUIET);
  if (store.quiet.unref) store.quiet.unref();
}

// A compact read-only fallback for offline relaunch. It must never be sent as a full record.
function remember(store, data) {
  check(store);
  const progress = data.progress ? core.parseProgress(JSON.stringify(data.progress)) : core.createInitialProgress();
  if (store.cloud && store.cloud.revision > data.revision) return store.cloud;
  store.cloud = { revision: data.revision, progress, requestRevision: data.requestRevision, syncVersion: data.syncVersion };
  const { vocab, listen, reader, starter, evidence, challenge, route, focus, month, conversation } = progress;
  try {
    wx.setStorageSync("lq.study." + store.id, JSON.stringify({ vocab, listen, reader, starter, evidence, challenge, route, focus, month, conversation }));
  } catch (error) {
    // Space for pending actions takes priority over this optional cache.
  }
  return store.cloud;
}

async function fetchCloud(store, requestId) {
  check(store);
  const path = PATH + "?sync=1" + (requestId ? "&requestId=" + encodeURIComponent(requestId) : "");
  const found = remember(store, await api.request(path));
  agreed(store);
  return found;
}

async function upload(store, current, progress, requestId) {
  if (current.syncVersion !== 1) throw new Error(UPGRADE);
  const saved = await api.request(PATH, {
    method: "PUT", data: { requestId, requireExact: true, knows: core.KNOWN_FIELDS, expectedRevision: current.revision, progress },
  });
  const result = remember(store, { ...saved, syncVersion: 1 });
  if (result.revision === current.revision + 1 && JSON.stringify(result.progress) !== JSON.stringify(progress))
    throw new Error(UPGRADE);
  return result;
}

// After a receipt expires, compare just the records touched by the interrupted batch.
function fingerprint(progress, ops) {
  const changed = {};
  for (const op of ops) {
    if (op.t === "listen") changed[op.event.id] = progress.listen && progress.listen.episodes[op.event.id];
    else if (op.t === "check") changed["check." + op.id] = progress.listen && progress.listen.checks && progress.listen.checks[op.id];
    else if (op.t === "talk") changed.talk = progress.starter && progress.starter.days;
    else if (op.t === "reader") changed["reader." + op.event.id] = progress.reader && progress.reader.passages[op.event.id];
    else if (op.t === "starter") changed.starter = progress.starter;
    else if (op.t === "book") changed["book." + op.rank] = "as" in op && progress.vocab
      ? core.savedMeanings(progress.vocab, op.rank)
      : progress.vocab && progress.vocab.book.includes(op.rank);
    else if (op.t === "saved") changed["saved." + op.key] = progress.vocab && progress.vocab.bookFrom && progress.vocab.bookFrom[op.key];
    else if (op.t === "evidence") changed["evidence." + op.event.id] = progress.evidence && progress.evidence.items[op.event.id];
    else if (op.t === "challenge") changed.challenge = progress.challenge;
    else if (op.t === "route") changed.route = progress.route;
    else if (op.t === "focus") changed.focus = progress.focus;
    else if (op.t === "month") changed.month = progress.month;
    else if (op.t === "phrases") changed["phrases." + op.id] = op.merges.map((merge) => core.savedMeanings(progress.vocab, merge.to));
    else if (op.t === "start") changed.start = progress.vocab && progress.vocab.startRank;
    else if (op.t === "placement") changed.placements = progress.vocab && progress.vocab.placements;
    else changed[op.rank] = progress.vocab && progress.vocab.cards[op.rank];
  }
  return JSON.stringify(changed);
}

async function drain(store) {
  check(store);
  if (!store.id) return persist(store);
  let conflicts = 0;
  let current = store.cloud;
  while (store.ops.length) {
    const sent = store.sent;
    if (!current || current.syncVersion !== 1 || sent) current = await fetchCloud(store, sent && sent.id);
    check(store);
    if (current.syncVersion !== 1) throw new Error(UPGRADE);
    if (sent && current.revision > sent.revision &&
        (current.requestRevision === sent.revision + 1 ||
         (current.requestRevision == null &&
          fingerprint(current.progress, store.ops.slice(0, sent.count)) === sent.fingerprint))) {
      store.ops.splice(0, sent.count);
    } else {
      // Preserve a request's exact batch on retry. Answers appended during flight are separate.
      const repeat = sent && sent.id && sent.revision === current.revision;
      const ops = store.ops.slice(0, repeat ? sent.count : store.ops.length);
      const { progress, bad } = replay(current.progress, ops);
      if (bad.length) {
        discard(store, bad);
        store.sent = null;
        persist(store);
        continue;
      }
      const requestId = repeat ? sent.id : api.uuid();
      store.sent = { id: requestId, revision: current.revision, count: ops.length, fingerprint: fingerprint(progress, ops) };
      persist(store);
      try {
        current = await upload(store, current, progress, requestId);
      } catch (error) {
        if (error.code !== "PROGRESS_CONFLICT" || ++conflicts >= 3) throw error;
        // A delayed first attempt could have reached the server during this retry.
        // Check its receipt before rebasing on the new revision.
        continue;
      }
      store.ops.splice(0, ops.length);
    }
    store.sent = null;
    persist(store);
  }
}

// Exactly one uploader per session. Extra actions can be appended while a PUT is in flight.
function retry(store) {
  try {
    store = store || open();
    check(store);
  } catch (error) {
    if (store) {
      store.saveError = SIGN_IN;
      notify(store);
    }
    return Promise.resolve(false);
  }
  if (store.flight) return store.flight;
  if (!store.ops.length && !store.dirty) return Promise.resolve(!store.saveError);
  store.flight = Promise.resolve().then(async () => {
    try {
      check(store);
      if (store.dirty) persist(store);
      while (store.ops.length) await drain(store);
      check(store);
      store.saveError = "";
      store.failures = 0;
      agreed(store);
    } catch (error) {
      store.saveError = error.status === 401 || error.code === "ACCOUNT_CHANGED" || error.message === SIGN_IN
        ? SIGN_IN
        : error.message === UPGRADE || error.code === "PROGRESS_UNSUPPORTED" ? UPGRADE
        : store.dirty || error.message === STORAGE ? STORAGE
        : error.status ? "已保存到本机，尚未同步。" + error.message
        : "已保存到本机，尚未同步。联网后会自动重试。";
    }
    store.flight = null;
    if (/尚未同步/.test(store.saveError)) later(store);
    notify(store);
    return !store.saveError;
  });
  notify(store);
  return store.flight;
}

/** Tries again by itself while the app is open: after 15 s, 30 s, 1 min, then every 2 min. */
function later(store) {
  clearTimeout(store.timer);
  store.timer = setTimeout(() => active === store && retry(store), Math.min(120, 15 * 2 ** store.failures) * 1000);
  // Lets the tests end. WeChat returns a number here.
  if (store.timer.unref) store.timer.unref();
  store.failures += 1;
}

/** Asked for by the learner. With nothing to send, the account is still read, or "synced" would be a guess. */
async function sync(store = open()) {
  try {
    if (store.ops.length || store.dirty) {
      if (!(await retry(store))) return { ok: false, message: store.saveError || "还没同步上，记录仍在本机" };
    } else {
      await fetchCloud(store);
      store.saveError = "";
      notify(store);
    }
    return { ok: true, message: "" };
  } catch (error) {
    const signedOut = error.status === 401 || error.message === SIGN_IN;
    return { ok: false, message: signedOut ? "登录已失效，请重新登录" : error.status ? "服务暂时不可用，请稍后再试" : "没连上网络，记录仍在本机" };
  }
}

// WeChat may signal a reconnection before the old request reports its timeout.
function reconnect() {
  const store = active;
  if (!store || !store.flight) return retry();
  return store.flight.then((ok) => ok || (active === store && retry(store)));
}

async function load(force = false, store = open()) {
  check(store);
  if (!store.id) return { revision: 0, progress: shown(readGuest(), store.ops), guest: true };
  if (store.ops.length) {
    // Studying goes on from what is on the phone when the connection is slow.
    const sending = retry(store);
    const known = store.cloud || wx.getStorageSync("lq.study." + store.id);
    await (known ? Promise.race([sending, new Promise((resolve) => setTimeout(resolve, PATIENCE))]) : sending);
  }
  else if (!store.cloud || force) {
    try {
      await fetchCloud(store);
    } catch (error) {
      if (error.status || (!store.cloud && !wx.getStorageSync("lq.study." + store.id))) throw error;
    }
  }
  check(store);
  const fallback = !store.cloud && wx.getStorageSync("lq.study." + store.id);
  if (!store.cloud && !fallback) throw new Error("请联网加载学习记录，待同步记录已保留。");
  const base = store.cloud ? store.cloud.progress : { ...core.createInitialProgress(), ...JSON.parse(fallback) };
  // What is saved on the phone counts everywhere at once, uploaded or not.
  return { revision: store.cloud ? store.cloud.revision : 0, progress: shown(base, store.ops) };
}

/** The record as this phone knows it, at once. For a page opened from another one that has loaded it. */
function peek(store) {
  const kept = store.id && !store.cloud && wx.getStorageSync("lq.study." + store.id);
  if (store.id && !store.cloud && !kept) return null;
  return shown(!store.id ? readGuest() : store.cloud ? store.cloud.progress : { ...core.createInitialProgress(), ...JSON.parse(kept) }, store.ops);
}

function shown(base, ops) {
  try {
    return apply(base, ops);
  } catch (error) {
    return replay(base, ops).progress;
  }
}

const studied = (record) =>
  Object.keys((record.vocab && record.vocab.cards) || {}).length ||
  Object.keys((record.listen && record.listen.episodes) || {}).length ||
  Object.keys((record.reader && record.reader.passages) || {}).length ||
  record.starter || Object.keys((record.route && record.route.items) || {}).length || Object.keys((record.challenge && record.challenge.items) || {}).length || (record.vocab && (record.vocab.placements.length || record.vocab.book.length || record.vocab.startRank > 1));

// A first sign-in can adopt guest work. Never replace concurrent or pending account work.
async function adoptGuest() {
  const store = open();
  if (!store.id || !wx.getStorageSync(GUEST)) return "none";
  const guest = readGuest();
  if (!studied(guest)) return "none";
  if (store.ops.length) return "kept";
  const cloud = await fetchCloud(store);
  check(store);
  if (store.ops.length || studied(cloud.progress)) return "kept";
  const progress = { ...cloud.progress };
  for (const key of ["vocab", "listen", "reader", "starter", "evidence", "challenge", "route", "focus", "month"]) if (guest[key]) progress[key] = guest[key];
  await upload(store, cloud, JSON.parse(core.serializeProgress(progress)), api.uuid());
  wx.removeStorageSync(GUEST);
  return "adopted";
}

const reset = () => {
  if (active) {
    clearTimeout(active.timer);
    clearTimeout(active.quiet);
  }
  active = null;
};

module.exports = { syncState, sync, peek, open, watch, load, record, retry, reconnect, reset, adoptGuest, isGuest, today: () => core.localDate() };
