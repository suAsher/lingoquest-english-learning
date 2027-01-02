const core = require("../../lib/core");
const judge = require("./judge");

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
      const variant = review ? review.variant ?? Number(review.label === drill.situations[1].zh) : Number(Boolean(entry && entry.pattern));
      const situation = drill.situations[variant];
      const hint = { title: pattern.en, hint: pattern.zh };
      const [first, second] = pattern.examples;
      const titled = (example) => ({ title: judge.patternTitle(pattern.en, drill.frame, example), hint: pattern.zh, taught: pattern.en });
      items.push(
        { ...hint, arrange: true, prompt: "先听例句，再按顺序点词。", label: first.zh, explanation: first.zh,
          reference: first.en, clip: `p${n}-${i}-0`, sample: `p${n}-${i}-0` },
        { ...titled(second.en), prompt: second.zh, label: second.zh, reference: second.en, check: "translate", frame: drill.frame, sample: `p${n}-${i}-1${second.take ? "v" + second.take : ""}` },
        { ...titled(situation.sample), prompt: situation.zh, label: situation.zh, reference: situation.sample, check: "situation", setting: judge.settingText(situation.en, situation.zh), variant, frame: drill.frame, sample: `s${n}-${i}-${variant}${situation.take ? "v" + situation.take : ""}` },
      );
    });
    return items;
  }
  const questions = extra.speak.map((question, index) => {
    const personal = judge.isPersonalQuestion(question.qEn);
    return {
      title: question.qEn, prompt: question.qZh, label: question.qZh, personal,
      reference: question.sample, keywords: personal ? [] : question.keywords,
      clip: `q${n}-${index}`, sample: `a${n}-${index}`,
    };
  });
  questions.push({
    title: "用自己的话复述这一集", prompt: `用 ${judge.retellLength(extra.retell.sample)}话讲讲人物、经过和结果。`, label: "用自己的话复述这一集",
    hint: extra.retell.keywords.join(" · "), keywords: extra.retell.keywords, retell: judge.retellLength(extra.retell.sample),
    reference: extra.retell.sample, explanation: extra.retell.sampleZh, sample: `r${n}`,
  });
  return questions;
}

/** `whole`: the gaps were right before, now the sentence around them is being put right. */
function feedback(card, text, whole = false) {
  if (!text) return { ok: false, message: "先跟读例句，明天再练一次。" };
  if (card.keywords) {
    if (card.personal) return { message: "这是开放题。说说自己的感受，可以和例句完全不同。" };
    const retelling = card.retell && judge.checkRetelling(card.keywords, text);
    if (retelling && retelling.incomplete) return { incomplete: true, message: retelling.message };
    // "not by the window" does not use the window as the answer does.
    const { hit: named } = judge.keywordCoverage(card.keywords, text);
    const hit = named.filter((word) => judge.stanceOf(text, word) !== "no" || judge.stanceOf(card.reference, word) === "no");
    const used = hit.length ? "你用到了 " + hit.join("、") + "。" : "";
    // The sample is one possible answer. Only the same sentence turned round is pointed out.
    const against = !retelling && judge.certain(judge.contradiction(card.reference, text));
    if (against) return { hit, message: against.message, fix: true };
    const slip = judge.grammarSlip(text);
    if (slip) return { hit, message: judge.slipText(slip), fix: true };
    return { hit, message: used + (retelling ? retelling.message : "对照参考，看看是否答到了重点。也可以用近义词。") };
  }
  if (card.check) {
    const check = judge.checkPattern(card.check, card.frame, card.reference, text, card.setting, card.taught);
    const { outcome, message, cause } = check;
    const fix = judge.needsFix(check);
    if (outcome === "incomplete") return { incomplete: true, message };
    // Another wording can be just as good, so the learner decides.
    return outcome === "self" ? { self: true, message, fix } : { ok: outcome === "match", message, cause, fix };
  }
  if (card.answer) {
    // Writing the whole sentence shows at least as much as filling the gaps.
    if (card.reference && judge.compareToReference(card.reference, text).verdict === "match") return { ok: true, message: "整句都写对了。" };
    const line = card.reference && judge.checkWhole(card.reference, card.answer, text);
    if (line) return { ok: line.ok, off: line.off, message: line.message, cause: judge.dictationCause(card.answer, line.gaps) };
    const count = (value) => (value.match(/[A-Za-z\d]+(?:['’][A-Za-z\d]+)*/g) || []).length;
    if (whole) return { incomplete: true, message: `空格已经填对了，这次把整句写完整，一共 ${count(card.reference)} 个词，你写了 ${count(text)} 个。` };
    if (card.reference && count(text) > count(card.answer))
      return { incomplete: true, message: `只写空着的 ${count(card.answer)} 个词就行。想写整句也可以，要和听到的一样完整。这次不算错，改一下再核对。` };
  }
  if (card.answer) return { ...judge.checkDictation(card.answer, text, card.reference), cause: judge.dictationCause(card.answer, text) };
  // The tiles hold exactly the words of the recording, so only their order can differ.
  return judge.compareToReference(card.reference, text).verdict === "match"
    ? { ok: true, message: "和原音一致。" }
    : { ok: false, message: judge.orderFeedback(card.reference, text), cause: "order" };
}

module.exports = { cards, feedback };
