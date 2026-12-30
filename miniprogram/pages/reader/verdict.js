/** The mark beside an answer. The first try decides it, and later practice never turns it into a hole. */
module.exports = (entry, ok, help = "看过翻译后答对", hinted = false) => {
  const first = entry && entry.first;
  // Without a judged first try there are only words, no mark.
  if (!first || first.again || first.ok === null) return { text: ok ? "答对了" : "没答对" };
  const alone = !(first.aids && first.aids.length);
  if (!first.ok) return ok ? { seal: "redo", text: hinted ? "按提示改对" : "后来答对" } : { seal: "miss", text: "没答对" };
  const text = alone ? "自己答对" : help;
  return { seal: alone ? "own" : "help", text: ok ? text : "第一次" + text + "，这次没答对" };
};
