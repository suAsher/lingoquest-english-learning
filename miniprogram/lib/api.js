const config = require("../config");

const TOKEN = "lq.token";
const USER = "lq.user";

function session() {
  return { token: wx.getStorageSync(TOKEN) || "", user: wx.getStorageSync(USER) || null };
}
function saveSession(data) {
  wx.setStorageSync(TOKEN, data.sessionToken);
  wx.setStorageSync(USER, data.user);
}
function clearSession() {
  wx.removeStorageSync(TOKEN);
  wx.removeStorageSync(USER);
}

/**
 * Before the domain is filed, test builds reach the server by IP, which WeChat only allows in
 * debug mode. Switch it on once (the mini program restarts); release builds never do this.
 */
function enableTestDebug() {
  if (config.env === "release" || wx.getStorageSync("lq.debugAsked")) return;
  wx.setStorageSync("lq.debugAsked", true);
  wx.setEnableDebug({ enableDebug: true });
}

/** Every call identifies itself as the mini program and carries the bearer token, never cookies. */
function request(path, { method = "GET", data } = {}) {
  const { token, user } = session();
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.apiBase + path,
      method,
      data,
      timeout: 50000,
      header: {
        "Content-Type": "application/json",
        "X-LingoQuest-Client": "miniprogram",
        "X-LingoQuest-Request": "1",
        "X-LingoQuest-Mp-Env": config.env,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(user && user.id ? { "X-Account-Id": user.id } : {}),
      },
      success(res) {
        const body = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300 && body.success) return resolve(body.data);
        const error = new Error((body.error && body.error.message) || "服务暂时不可用，请稍后重试");
        error.code = body.error && body.error.code;
        error.status = res.statusCode;
        if (token && res.statusCode === 401 && error.code !== "INVALID_CREDENTIALS" && token === session().token)
          clearSession();
        reject(error);
      },
      fail(result) {
        // WeChat's own reason (domain not allowed, certificate, timeout) helps tell the cases apart.
        const reason = (result && result.errMsg) || "";
        if (/domain list/.test(reason)) enableTestDebug();
        reject(new Error(`网络连接失败，请检查网络后重试${reason ? `（${reason}）` : ""}`));
      },
    });
  });
}

/** Refreshes the stored user; resolves to null when signed out. */
async function currentUser() {
  const { token } = session();
  if (!token) return null;
  try {
    const data = await request("/api/session");
    if (session().token !== token) return session().user;
    if (!data.user) {
      clearSession();
      return null;
    }
    wx.setStorageSync(USER, data.user);
    return { ...data.user, membership: data.membership };
  } catch (error) {
    // Offline: keep the stored account so learning can continue to show.
    return session().user;
  }
}

const uuid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });

module.exports = { request, session, saveSession, clearSession, currentUser, uuid };
