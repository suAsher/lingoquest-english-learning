// Answers the learner chose to keep. Stored on this phone only, apart from the study record,
// and separately for each account.
const core = require("./core");
const progress = require("./progress");

const key = () => "lq.kept." + (progress.open().id || "guest");
const read = () => core.parseKept(wx.getStorageSync(key()));

function change(edit) {
  const before = read();
  const next = edit(before);
  if (next === before) return before;
  try {
    wx.setStorageSync(key(), JSON.stringify(next));
  } catch (error) {
    throw new Error("本机空间不足，没有保存。");
  }
  return next;
}

/** What a practice page shows for an answer: "" hides it, "offer" or "kept". */
function offer(entry) {
  if (!entry || !entry.answer.trim()) return "";
  try {
    const state = read();
    return state.mode === "off" ? "" : core.isKept(state, entry) ? "kept" : "offer";
  } catch (error) {
    // The growth page explains unreadable data. Practice goes on without the button.
    return "";
  }
}

function confirm(options) {
  return new Promise((done) => wx.showModal({ ...options, success: (result) => done(result.confirm), fail: () => done(false) }));
}

/** Explains where the text goes before the first one, then keeps it. */
async function keep(entry) {
  const owner = key();
  if (read().mode === "ask" && !(await confirm({
    title: "保留这次回答", content: core.KEEP_NOTICE, confirmText: "保留", cancelText: "不保留",
  }))) return "offer";
  // The dialog can outlast a sign-out.
  if (key() !== owner) return "";
  change((state) => core.keepAnswer(state, entry));
  return offer(entry);
}

module.exports = { read, change, offer, keep, confirm, clear: () => wx.removeStorageSync(key()) };
