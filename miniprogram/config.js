/**
 * Where the mini program finds the LingoQuest server.
 * - The released version uses the filed domain, which must be listed under 开发管理 → 服务器域名
 *   (request / downloadFile 合法域名).
 * - Development and trial builds use the server's IP address (trusted certificate), so testing
 *   works before the filing is approved: in the developer tool tick 「不校验合法域名」, and on a
 *   phone open 「开发调试」 from the preview's ··· menu.
 */
const DOMAIN = "https://ashersucloud.xyz";
const IP = "https://123.57.212.113";

let env = "release";
try {
  env = wx.getAccountInfoSync().miniProgram.envVersion || "release";
} catch (error) {
  /* Outside WeChat (tests): treat as release. */
}
const base = env === "release" ? DOMAIN : IP;

module.exports = {
  apiBase: base,
  webUrl: `${base}/`,
  version: "0.27.1",
  env,
};
