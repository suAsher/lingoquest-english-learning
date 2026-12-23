// Only bundled clips are written to the phone. No learner files, recordings or credentials.
// The recordings live in the drills subpackage to keep the main package small. WeChat only
// preloads subpackages that contain a page. It serves them itself, so the first lesson still
// plays if our domain cannot be reached.
const bundled = new Set(require("./clip-list"));
const ready = new Map();
let clips = null;
let loading = null;

/** Starts the download unless it is done or under way. Resolves either way. */
function load() {
  if (clips) return null;
  if (loading) return loading;
  let settled = false;
  const attempt = new Promise((resolve) => {
    const settle = (value) => {
      if (value) clips = value;
      settled = true;
      loading = null; // After a failure the next playback tries again.
      resolve();
    };
    try {
      // WeChat calls back once the subpackage has arrived. Node returns the module directly.
      const direct = require("../pages/drills/first-clips.js", settle, () => settle());
      if (direct) settle(direct);
    } catch (error) {
      settle();
    }
  });
  if (!settled) loading = attempt;
  return clips ? null : attempt;
}

/** A local file for a bundled clip, or "" when it has to come from the website. */
function file(path) {
  if (ready.has(path)) return ready.get(path);
  if (!clips || !bundled.has(path)) return "";
  if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) return "";
  const dest = wx.env.USER_DATA_PATH + "/lq-bundled" + path.replace(/\//g, "-");
  try {
    wx.getFileSystemManager().writeFileSync(dest, clips[path], "base64");
    ready.set(path, dest);
    return dest;
  } catch (error) {
    // Full device or unsupported local storage: try normal HTTPS playback.
    return "";
  }
}

/** The download to wait for before playing this clip, or null when there is none. */
const pending = (path) => (bundled.has(path) ? load() : null);

module.exports = { file, pending };
