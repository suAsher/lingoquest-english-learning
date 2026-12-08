const api = require("./api");
const progress = require("./progress");

const wxCode = () =>
  new Promise((resolve, reject) =>
    wx.login({
      success: (result) => (result.code ? resolve(result.code) : reject(new Error("微信登录失败，请重试"))),
      fail: () => reject(new Error("微信登录被取消或失败")),
    }),
  );

/** Keep the session, then move any guest learning into a new account. */
async function finishSignIn(data) {
  api.saveSession(data);
  progress.reset();
  let adopted = "none";
  try {
    adopted = await progress.adoptGuest();
  } catch (error) {
    /* The guest record stays on the phone; nothing is lost. */
  }
  if (adopted === "adopted") wx.showToast({ title: "已把本机学习记录存进账号", icon: "none" });
  return data;
}

/**
 * One tap: signs in with the WeChat account. A WeChat seen for the first time gets a new
 * LingoQuest account straight away (a web password can be added later under 我的).
 */
async function wechatOneTap() {
  const result = await api.request("/api/auth/wechat/login", { method: "POST", data: { code: await wxCode() } });
  if (result.linked) return finishSignIn(result);
  return finishSignIn(
    await api.request("/api/auth/wechat/register", { method: "POST", data: { ticket: result.ticket } }),
  );
}

/** Links the WeChat in use to the account that is signed in with a password. */
async function bindWechat() {
  return api.request("/api/me/wechat/bind", { method: "POST", data: { code: await wxCode() } });
}

module.exports = { wechatOneTap, bindWechat, finishSignIn };
