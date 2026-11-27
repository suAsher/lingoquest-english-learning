// Web Speech errors distinguish cancellation, voice failure and audio permissions:
// https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisErrorEvent/error
const messages = {
  canceled: "朗读已停止。",
  interrupted: "朗读已停止。",
  "audio-busy": "声音输出正被占用，请结束其他音频操作后重新点击示范。",
  "audio-hardware": "浏览器未能连接声音输出设备，请检查扬声器或耳机后重试。",
  network: "这个音色需要的网络连接失败，请选择已安装的本机英语声音后重试。",
  "synthesis-unavailable": "浏览器的朗读引擎暂不可用，请重新打开浏览器后重试。",
  "synthesis-failed":
    "英语朗读引擎启动或播放失败，请在「朗读声音」换一个声音后重试。",
  "language-unavailable":
    "英语语音暂不可用，请选择其他英语声音，或在系统中安装英语语音。",
  "voice-unavailable":
    "所选英语声音无法使用，请在「朗读声音」选择其他声音后重试。",
  "text-too-long": "这段朗读内容过长，请拆成较短的句子后重试。",
  "invalid-argument": "朗读引擎不接受当前播放参数，请关闭慢速播放后重试。",
  "not-allowed":
    "浏览器未允许这次朗读，请在网站声音设置中允许播放，再点击示范。",
} as const;
const recoverable = [
  "voice-unavailable",
  "language-unavailable",
  "synthesis-failed",
  "synthesis-unavailable",
  "network",
];

/** Only known codes enter UI messages; browser event contents may be untrusted. */
export function scriptPlaybackFailure(value: unknown) {
  const code =
    typeof value === "string" && Object.hasOwn(messages, value)
      ? (value as keyof typeof messages)
      : "unknown";
  const canceled = code === "canceled" || code === "interrupted";
  const message =
    code === "unknown"
      ? "浏览器朗读遇到未识别的错误，请换一个英语声音后重试。"
      : messages[code];
  return {
    code,
    canceled,
    recoverable: recoverable.includes(code),
    message: canceled ? message : `${message}（${code}）`,
  };
}
