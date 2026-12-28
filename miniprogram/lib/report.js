// "这题有问题" under an answered question. It is a dialog, not a page, so the exercise stays as it is.
const api = require("./api");
const config = require("../config");
const core = require("./core");

let sending = false;

function send(item) {
  return api.request("/api/me/feedback", {
    method: "POST",
    data: { version: config.version, ...item },
  });
}

function submit(item) {
  if (sending) return;
  sending = true;
  return send(item).then(
    () => {
      sending = false;
      wx.showToast({ title: "已提交，谢谢", icon: "none" });
    },
    (error) => {
      sending = false;
      // The same number is sent again, so a lost answer never files it twice.
      wx.showModal({
        title: "没有发出去",
        content: error.message,
        confirmText: "重试",
        success: ({ confirm }) => confirm && submit(item),
      });
    },
  );
}

function report(where) {
  if (!api.session().token)
    return wx.showModal({
      title: "登录后才能提交",
      content: "在「我的」登录后，可以直接在题目下面报错，也能看到处理结果。",
      showCancel: false,
      confirmText: "知道了",
    });
  wx.showModal({
    title: "这题有问题",
    editable: true,
    placeholderText: "例如：答案不对、中英文对不上（可不填）",
    confirmText: "提交",
    success: ({ confirm, content }) => {
      if (!confirm) return;
      const text = String(content || "").trim().slice(0, core.FEEDBACK_MAX) || core.FEEDBACK_NO_WORDS;
      submit({ requestId: api.uuid(), kind: "content", text, where: where.slice(0, 120) });
    },
  });
}

module.exports = { report, send };
