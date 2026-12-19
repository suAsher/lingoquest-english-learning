// All channels use the same HTTPS origin. Keep the channel for API feature flags.
const base = "https://ashersucloud.xyz";
let env = "release";
try {
  env = wx.getAccountInfoSync().miniProgram.envVersion || "release";
} catch (error) {
  /* Outside WeChat (tests): use the release defaults. */
}

module.exports = {
  apiBase: base,
  webUrl: `${base}/`,
  version: "0.28.5",
  env,
};
