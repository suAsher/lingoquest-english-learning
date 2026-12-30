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

/** Words answered wrong at their first try today, and whether they were put right since. */
const missKey = (owner) => "lq.vocab.missed." + (owner || "guest");
function missedToday(owner, day) {
  const saved = wx.getStorageSync(missKey(owner));
  return saved && saved.day === day && Array.isArray(saved.list) ? saved.list.filter((item) => item && Number.isInteger(item.rank)) : [];
}
function noteMiss(owner, day, rank, ok) {
  const list = missedToday(owner, day);
  const known = list.find((item) => item.rank === rank);
  if (ok && !known) return;
  try {
    // How it stands now, and whether it was right in between.
    wx.setStorageSync(missKey(owner), { day, list: known ? list.map((item) => (item === known ? { rank, ok, ...(known.was || known.ok || ok ? { was: true } : {}) } : item)) : [...list, { rank, ok: false }].slice(-300) });
  } catch (error) {
    // The review plan already knows the word. Only this list is shorter.
  }
}

/** The group of words being practised, as it stands. Kept on this phone for the day. */
const groupKey = (owner) => "lq.vocab.group." + (owner || "guest");
function readGroup(owner, day) {
  const saved = wx.getStorageSync(groupKey(owner));
  return saved && saved.day === day && Array.isArray(saved.queue) && saved.index > 0 && saved.tally ? saved : null;
}
function keepGroup(owner, group) {
  try {
    if (group) wx.setStorageSync(groupKey(owner), group);
    else wx.removeStorageSync(groupKey(owner));
  } catch (error) {
    // The answers are in the record. Only the place in this group would be lost.
  }
}
/** Words missed in this group still wait to be tried again. */
const isCorrecting = (owner, day) => {
  const group = readGroup(owner, day);
  return Boolean(group && group.queue.slice(group.index).some(({ retry }) => retry));
};
module.exports = { isDone, markDone, missedToday, noteMiss, readGroup, keepGroup, isCorrecting };
