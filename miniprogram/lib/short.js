// Today's three-minute set, kept on this phone for each account. The sentence being written is
// kept beside it until it has been handed in, and never uploaded.
const core = require("./core");

const key = (owner) => "lq.short." + (owner || "guest");
const read = (owner) => core.savedShort(wx.getStorageSync(key(owner)), core.localDate());
function write(owner, set) {
  try {
    wx.setStorageSync(key(owner), JSON.stringify(set));
  } catch (error) {
    // Only the place is lost. What was answered is in the study record.
  }
}
const draftKey = (owner) => "lq.short.draft." + (owner || "guest");
const same = (draft, set) => draft && draft.day === set.day && draft.id === set.id && draft.pattern === set.pattern;
/** The unfinished sentence of this very question, or nothing. */
function readDraft(owner, set) {
  const draft = wx.getStorageSync(draftKey(owner));
  return same(draft, set) && typeof draft.text === "string" ? draft.text : "";
}
function writeDraft(owner, set, text) {
  try {
    if (text) wx.setStorageSync(draftKey(owner), { day: set.day, id: set.id, pattern: set.pattern, text });
    else wx.removeStorageSync(draftKey(owner));
  } catch (error) {
    // The words stay on the page. Only leaving now would lose them.
  }
}
module.exports = { read, write, readDraft, writeDraft };
