const core = require("../../lib/core");

function sentenceBoard(sentence, seed, built = []) {
  const answer = core.sentenceTokens(sentence);
  const tokens = answer.map((text, id) => ({ text, id }));
  let mixed = core.shuffled(tokens, seed);
  if (mixed.every((token, i) => token.id === i)) mixed = [...mixed.slice(1), mixed[0]];
  return {
    // Every word keeps its slot. `answer` only reserves the height of the result.
    slots: mixed.map((token) => ({ ...token, used: built.includes(token.id) })),
    answer: tokens,
    bank: mixed.filter((token) => !built.includes(token.id)),
    built: built.map((id) => tokens[id]),
    correct: built.map((id) => answer[id]).join(" ").toLowerCase() === answer.join(" ").toLowerCase(),
  };
}

/** The largest size in px at which a word stays on one line. Widths are measured from the heavy system font. */
function fit(word) {
  const width = wx.getWindowInfo ? wx.getWindowInfo().windowWidth : 375;
  return Math.min(56, Math.floor((width - 70) / (0.5 * word.length + 1.4)));
}

/** Four short answers sit two by two. Anything longer gets a line of its own. */
function twoByTwo(options) {
  return options.length === 4 && options.every(({ text }) => text.length < 13);
}

/** A review date as people say it. */
function dayText(date, today) {
  return date <= today ? "今天" : date === core.addDays(today, 1) ? "明天" : `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`;
}

module.exports = { sentenceBoard, fit, twoByTwo, dayText };
