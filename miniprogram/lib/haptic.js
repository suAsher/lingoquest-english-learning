// Short system haptics, as iOS uses them: a tick for a choice, a firmer one when something is finished.
// The phone's own settings decide whether they are felt. A wrong answer never feels stronger.
function play(type) {
  if (typeof wx === "undefined" || !wx.vibrateShort) return;
  wx.vibrateShort({ type, fail() {} });
}
module.exports = { tap: () => play("light"), done: () => play("medium") };
