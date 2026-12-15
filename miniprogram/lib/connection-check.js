const { apiBase } = require("../config");

const TIMEOUT = 8000;
const failed = (text) => ({ ok: false, text });

// Never expose WeChat's raw error, the server body, or a path in page data.
function explain(error) {
  const message = (error && error.errMsg) || "";
  if (/domain list|合法域名|domain not allowed/i.test(message)) return failed("微信拦截了域名");
  if (/timeout|timed out|超时/i.test(message)) return failed("连接超时");
  if (/ssl|tls|certificate|证书/i.test(message)) return failed("证书验证失败");
  if (/dns|resolve host|解析域名/i.test(message)) return failed("域名解析失败");
  return failed("网络连接失败");
}

function verifyHealth(response) {
  const body = response.data;
  const data = body && body.success === true && body.data;
  if (!data || data.status !== "ok" || typeof data.version !== "string" ||
      !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(data.version)) return failed("接口返回异常");
  return { ok: true, text: "正常 · " + data.version };
}

function verifyAudio(response) {
  if (!response.tempFilePath) return failed("未收到文件");
  // A missing static file can return the website's HTML with HTTP 200.
  try {
    const bytes = new Uint8Array(wx.getFileSystemManager().readFileSync(response.tempFilePath));
    if (String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") return failed("文件格式异常");
    return { ok: true, text: "下载成功" };
  } catch (error) {
    return failed("无法校验下载文件");
  }
}

function probe(start, verify) {
  return new Promise((resolve) => {
    let task;
    const timer = setTimeout(() => {
      resolve(failed("连接超时"));
      if (task && task.abort) task.abort();
    }, TIMEOUT);
    function finish(result) {
      clearTimeout(timer);
      resolve(result);
    }
    try {
      task = start({
        timeout: TIMEOUT,
        success(response) {
          const code = response && response.statusCode;
          if (code === 200) return finish(verify(response));
          finish(failed(Number.isInteger(code) && code >= 100 && code < 600
            ? "返回错误 " + code : "返回异常"));
        },
        fail(error) { finish(explain(error)); },
      });
    } catch (error) {
      finish(explain(error));
    }
  });
}

// Public endpoints only. The account request helper adds credentials, so do not use it here.
module.exports = async function checkConnection() {
  const [health, audio] = await Promise.all([
    probe((options) => wx.request({ ...options, method: "GET", url: apiBase + "/api/health" }), verifyHealth),
    probe((options) => wx.downloadFile({ ...options, url: apiBase + "/media/listen/work/1-3.m4a" }), verifyAudio),
  ]);
  return { health, audio };
};
