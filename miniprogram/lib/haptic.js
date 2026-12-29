// Short system haptics, as iOS uses them: a tick for a choice, a firmer one when something is finished.
// The phone's own settings decide whether they are felt. A wrong answer never feels stronger.
function play(type) {
  if (typeof wx === "undefined" || !wx.vibrateShort) return;
  // The screen goes first.
  setTimeout(() => wx.vibrateShort({ type, fail() {} }), 0);
}
module.exports = { tap: () => play("light"), done: () => play("medium") };
