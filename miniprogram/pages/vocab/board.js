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

module.exports = { sentenceBoard };
