// Today's three-minute set, kept on this phone for each account. No text is stored.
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
module.exports = { read, write };
