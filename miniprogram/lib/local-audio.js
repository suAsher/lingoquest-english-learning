// Only bundled clips are written here. No learner files, recordings or credentials.
const ready = new Map();
module.exports = function bundledClip(path) {
  if (ready.has(path)) return ready.get(path);
  if (!wx.env || !wx.env.USER_DATA_PATH || !wx.getFileSystemManager) return "";
  const clips = require("./first-clips");
  if (!Object.prototype.hasOwnProperty.call(clips, path)) return "";
  const dest = wx.env.USER_DATA_PATH + "/lq-bundled" + path.replace(/\//g, "-");
  try {
    wx.getFileSystemManager().writeFileSync(dest, clips[path], "base64");
    ready.set(path, dest);
    return dest;
  } catch {
    // Full device or unsupported local storage: try normal HTTPS playback.
    return "";
  }
};
