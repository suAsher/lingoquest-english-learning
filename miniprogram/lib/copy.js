/**
 * Copying needs the learner's consent to WeChat's privacy guide. WeChat asks for it by itself and
 * says nothing when it is refused, so the page tells what happened and how to go on without it.
 */
const REFUSED = [103, 104, 112];
function copy(text, { byHand = "", done } = {}) {
  wx.setClipboardData({
    data: text,
    success: () => done && done(),
    fail: ({ errno, errMsg = "" } = {}) => {
      const refused = REFUSED.includes(errno) || /privacy/i.test(errMsg);
      if (!refused) return wx.showToast({ title: "没能复制，请重试", icon: "none" });
      wx.showModal({
        title: "没有复制",
        content: `微信要求先同意《隐私保护指引》才能复制。只影响复制，学习和同步照常。${byHand}`,
        confirmText: "重新同意",
        cancelText: "不复制",
        success: ({ confirm }) => confirm && copy(text, { byHand, done }),
      });
    },
  });
}
module.exports = copy;
