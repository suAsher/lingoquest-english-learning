const api = require("./api");
const progress = require("./progress");
const core = require("./core");

const wxCode = () =>
  new Promise((resolve, reject) =>
    wx.login({
      success: (result) => (result.code ? resolve(result.code) : reject(new Error("微信登录失败，请重试"))),
      fail: () => reject(new Error("微信登录被取消或失败")),
    }),
  );

/** Signing in for the first time asks for agreement to the terms; the answer is remembered per version. */
function agreeOnce() {
  if (wx.getStorageSync("lq.consent") === core.LEGAL_VERSION) return Promise.resolve();
  return new Promise((resolve, reject) =>
    wx.showModal({
      title: "用户协议与隐私政策",
      content:
        "同意后继续登录。请先在“我的”阅读《用户协议》和《隐私政策》。微信登录只获取本小程序的用户标识。未绑定时会创建账号，空账号会自动带入本机游客学习进度。",
      // WeChat refuses to open a dialog whose button text is longer than four characters.
      confirmText: "同意",
      cancelText: "不同意",
      success: (result) => {
        if (!result.confirm) return reject(new Error("需要同意用户协议和隐私政策后才能登录，不登录也可以继续学习"));
        wx.setStorageSync("lq.consent", core.LEGAL_VERSION);
        resolve();
      },
      fail: () => reject(new Error("没能打开协议确认，请再点一次，或改用账号密码登录")),
    }),
  );
}

/** Keep the session, then move any guest learning into a new account. */
async function finishSignIn(data) {
  api.saveSession(data);
  progress.reset();
  let adopted = "none";
  try {
    adopted = await progress.adoptGuest();
  } catch (error) {
    /* The guest record stays on the phone; nothing is lost. */
    wx.showToast({ title: "本机学习记录还未转入账号", icon: "none" });
  }
  if (adopted === "adopted") wx.showToast({ title: "已把本机学习记录存进账号", icon: "none" });
  progress.retry();
  return data;
}

/**
 * One tap: signs in with the WeChat account. A WeChat seen for the first time gets a new
 * LingoQuest account straight away (a web password can be added later under 我的).
 */
async function wechatOneTap() {
  await agreeOnce();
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

module.exports = { wechatOneTap, bindWechat, finishSignIn, agreeOnce };
