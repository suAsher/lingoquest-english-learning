// WeChat downloads a new release in the background and only runs it on a later cold start.
// Offer the restart earlier, but never in the middle of an exercise: a restart drops answers
// that are still on the page. Today and Me hold nothing unsaved, so the question waits for them.
const CALM = ["pages/today/index", "pages/me/index"];
let ready = null;

const route = () => {
  const stack = typeof getCurrentPages === "function" ? getCurrentPages() : [];
  return stack.length ? stack[stack.length - 1].route : "";
};

/** Asks once per launch, and only when a downloaded release is waiting. */
function offer() {
  if (!ready || !CALM.includes(route())) return;
  const manager = ready;
  ready = null;
  wx.showModal({
    title: "有新版本",
    content: "重启后就能使用，学习记录会保留。",
    confirmText: "马上更新",
    cancelText: "稍后",
    success: ({ confirm }) => {
      if (confirm) manager.applyUpdate();
    },
  });
}

/** Called once at launch. If the download fails, WeChat tries again on a later launch. */
function watch() {
  if (!wx.getUpdateManager) return;
  const manager = wx.getUpdateManager();
  manager.onUpdateReady(() => {
    ready = manager;
    offer();
  });
}

module.exports = { offer, watch };
