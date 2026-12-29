// The three parts of a day, once finished, stay finished: ten extra words afterwards are extra.
const key = (owner) => "lq.day." + (owner || "guest");
const isDone = (owner, day) => wx.getStorageSync(key(owner)) === day;
function markDone(owner, day) {
  try {
    if (!isDone(owner, day)) wx.setStorageSync(key(owner), day);
  } catch (error) {
    // The record itself still says what was finished.
  }
}
module.exports = { isDone, markDone };
