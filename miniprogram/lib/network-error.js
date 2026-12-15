const config = require("../config");

// A domain configuration error will not be fixed by retrying or changing networks.
module.exports = function networkError(result) {
  const reason = (result && result.errMsg) || "";
  if (/domain list|合法域名/i.test(reason)) {
    return new Error(
      config.env === "release"
        ? "小程序暂时无法连接学习服务。请稍后重试，或前往网页版学习。"
        : `微信未允许访问 ${config.apiBase}。请到「我的」点「检查连接」，核对服务器域名。`,
    );
  }
  return new Error(
    `网络连接失败，请检查网络后重试${reason ? `（${reason}）` : ""}`,
  );
};
