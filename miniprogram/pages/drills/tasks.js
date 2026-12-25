const core = require("../../lib/core");

// Fixed indices match the web exercises. A single review points into the same deck.
function cards(kind, episode, extra, entry, review) {
  const n = episode.n;
  if (kind === "dictation") return episode.dictation.map(({ line, blanks }) => {
    const source = episode.lines[line];
    const words = [];
    const prompt = source.en.replace(/[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g, (token) => {
      if (!blanks.some((word) => word.toLowerCase() === token.toLowerCase())) return token;
      words.push(token);
      return "____";
    });
    const clip = `${n}-${line}`;
    return {
      title: "按顺序写出缺少的词，用空格隔开", prompt, label: source.zh, clip, line,
      reference: source.en, explanation: source.zh, answer: words.join(" "), sample: clip,
    };
  });
  if (kind === "pattern") {
    const items = [];
    episode.patterns.forEach((pattern, i) => {
      const drill = extra.patterns[i];
      const variant = review ? Number(review.label === drill.situations[1].zh) : Number(Boolean(entry && entry.pattern));
      const situation = drill.situations[variant];
      const hint = { title: pattern.en, hint: pattern.zh };
      const [first, second] = pattern.examples;
      items.push(
        { ...hint, arrange: true, prompt: "先听例句，再按顺序点词。", label: first.zh, explanation: first.zh,
          reference: first.en, clip: `p${n}-${i}-0`, sample: `p${n}-${i}-0` },
        { ...hint, prompt: second.zh, label: second.zh, reference: second.en, check: "translate", frame: drill.frame, sample: `p${n}-${i}-1` },
        { ...hint, prompt: situation.zh, label: situation.zh, reference: situation.sample, check: "situation", frame: drill.frame, sample: `s${n}-${i}-${variant}` },
      );
    });
    return items;
  }
  const questions = extra.speak.map((question, index) => {
    const personal = core.isPersonalQuestion(question.qEn);
    return {
      title: question.qEn, prompt: question.qZh, label: question.qZh, personal,
      reference: question.sample, keywords: personal ? [] : question.keywords,
      clip: `q${n}-${index}`, sample: `a${n}-${index}`,
    };
  });
  questions.push({
    title: "用自己的话复述这一集", prompt: "用 3 到 5 句话讲讲人物、经过和结果。", label: "用自己的话复述这一集",
    hint: extra.retell.keywords.join(" · "), keywords: extra.retell.keywords, retell: true,
    reference: extra.retell.sample, explanation: extra.retell.sampleZh, sample: `r${n}`,
  });
  return questions;
}

function feedback(card, text) {
  if (!text) return { ok: false, message: "先跟读例句，明天再练一次。" };
  if (card.keywords) {
    if (card.personal) return { message: "这是开放题。说说自己的感受，可以和例句完全不同。" };
    const retelling = card.retell && core.checkRetelling(card.keywords, text);
    if (retelling && retelling.incomplete) return { incomplete: true, message: retelling.message };
    const { hit } = core.keywordCoverage(card.keywords, text);
    const used = hit.length ? "你用到了 " + hit.join("、") + "。" : "";
    return { hit, message: used + (retelling ? retelling.message : "对照参考，看看是否答到了重点。也可以用近义词。") };
  }
  if (card.check) {
    const { outcome, message } = core.checkPattern(card.check, card.frame, card.reference, text);
    if (outcome === "incomplete") return { incomplete: true, message };
    // Another wording can be just as good, so the learner decides.
    return outcome === "self" ? { self: true, message } : { ok: outcome === "match", message };
  }
  const expected = card.answer || card.reference;
  const check = core.compareToReference(expected, text);
  if (check.verdict === "match") return { ok: true, message: card.answer ? "听写正确。" : "和例句一致。" };
  const message = core.changedNegation(expected, text) ? "肯定和否定不同，请检查原意。"
    : !check.missing.length && !check.extra.length ? "单词都有了，检查一下语序。"
    : check.missing.length ? "和参考相比少了 " + check.missing.join("、") + "。"
    : "和参考相比多了 " + check.extra.join("、") + "。";
  return { ok: false, message };
}

module.exports = { cards, feedback };
