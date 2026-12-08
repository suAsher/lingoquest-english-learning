require("./polyfill");
const core = require("./core");
const api = require("./api");

/** Without an account the record lives on this phone, in the same format the server keeps. */
const GUEST = "lq.guest";
let cache = null;

const isGuest = () => !api.session().token;

function readGuest() {
  const raw = wx.getStorageSync(GUEST);
  try {
    return raw ? core.parseProgress(raw) : core.createInitialProgress();
  } catch (error) {
    return core.createInitialProgress();
  }
}

/** The learning record: the account's (as the web app stores it) or this phone's guest record. */
async function load(force = false) {
  if (isGuest()) return { revision: 0, progress: readGuest(), guest: true };
  if (cache && !force) return cache;
  const data = await api.request("/api/me/progress");
  const progress = data.progress
    ? core.parseProgress(JSON.stringify(data.progress))
    : core.createInitialProgress();
  cache = { revision: data.revision, progress };
  return cache;
}

/**
 * Applies a pure change and saves it. With an account the server's revision check applies:
 * if the web app saved in the meantime, the change is replayed on the newer record.
 */
async function update(change) {
  if (isGuest()) {
    const json = core.serializeProgress(change(readGuest()));
    wx.setStorageSync(GUEST, json);
    return { revision: 0, progress: core.parseProgress(json), guest: true };
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const current = await load(attempt > 0);
    const next = JSON.parse(core.serializeProgress(change(current.progress)));
    try {
      const saved = await api.request("/api/me/progress", {
        method: "PUT",
        data: { expectedRevision: current.revision, progress: next },
      });
      cache = { revision: saved.revision, progress: core.parseProgress(JSON.stringify(next)) };
      return cache;
    } catch (error) {
      if (error.status !== 409) throw error;
      cache = null;
    }
  }
  throw new Error("学习记录正在别处更新，请稍后再试");
}

const studied = (record) =>
  Object.keys((record.vocab && record.vocab.cards) || {}).length +
  Object.keys((record.listen && record.listen.episodes) || {}).length;

/**
 * Right after signing in: a new account takes over what was learned as a guest. An account
 * that already has records keeps them, and the guest record stays on the phone untouched.
 */
async function adoptGuest() {
  const raw = wx.getStorageSync(GUEST);
  if (!raw || isGuest()) return "none";
  const guest = readGuest();
  if (!studied(guest)) {
    wx.removeStorageSync(GUEST);
    return "none";
  }
  cache = null;
  const cloud = await load(true);
  if (studied(cloud.progress)) return "kept";
  await update((record) => ({
    ...record,
    ...(guest.vocab ? { vocab: guest.vocab } : {}),
    ...(guest.listen ? { listen: guest.listen } : {}),
  }));
  wx.removeStorageSync(GUEST);
  return "adopted";
}

const reset = () => {
  cache = null;
};

module.exports = { load, update, reset, adoptGuest, isGuest, today: () => core.localDate() };
