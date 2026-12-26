// The fox's one line on Today, and the learner's choice to hide it. Kept on this phone.
const core = require("./core");
const { draftKey, readDraft } = require("./listen-action");

const OFF = "lq.fox.off";
const off = () => wx.getStorageSync(OFF) === true;
function setOff(value) {
  try {
    if (value) wx.setStorageSync(OFF, true);
    else wx.removeStorageSync(OFF);
  } catch (error) {
    wx.showToast({ title: "本机空间不足，没有保存", icon: "none" });
  }
}
/** `listen` is the card Today shows, with the episode that would go on. */
function line(owner, record, listen, today) {
  if (off()) return "";
  const resume = listen && listen.started
    ? { title: listen.title, line: readDraft(draftKey(owner, listen.id)).line } : null;
  return core.foxLine(record, today, resume);
}
module.exports = { off, setOff, line };
