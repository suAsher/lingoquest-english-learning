require("./polyfill");
const core = require("./core");
const api = require("./api");

let cache = null;

/** The account's learning record, exactly as the web app stores it. */
async function load(force = false) {
  if (cache && !force) return cache;
  const data = await api.request("/api/me/progress");
  const progress = data.progress
    ? core.parseProgress(JSON.stringify(data.progress))
    : core.createInitialProgress();
  cache = { revision: data.revision, progress };
  return cache;
}

/**
 * Applies a pure change and saves it with the server's revision check. If the web app saved
 * in the meantime, the change is replayed on the newer record instead of overwriting it.
 */
async function update(change) {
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

const reset = () => {
  cache = null;
};

module.exports = { load, update, reset, today: () => core.localDate() };
