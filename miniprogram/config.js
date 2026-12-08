/**
 * Where the mini program finds the LingoQuest server. It must be an HTTPS domain that is
 * filed (ICP) and listed under 开发管理 → 服务器域名 → request 合法域名 in the mini program console.
 * While the domain is not ready, the WeChat developer tool can use the IP with
 * "不校验合法域名" ticked (development only; real phones need the domain).
 */
module.exports = {
  apiBase: "https://ashersucloud.xyz",
  webUrl: "https://ashersucloud.xyz/",
  version: "0.25.0",
};
