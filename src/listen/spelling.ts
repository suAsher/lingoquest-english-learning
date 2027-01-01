/** Feedback for dictation: tells a slip of spelling from a word that was not heard. */
import { isFormOf } from "./forms";
import { answerTokens } from "./lines";

/** Where two spellings first and last differ, once equal ends are set aside. */
function difference(target: string, written: string) {
  let start = 0;
  while (
    start < target.length &&
    start < written.length &&
    target[start] === written[start]
  )
    start++;
  let end = 0;
  while (
    end < target.length - start &&
    end < written.length - start &&
    target.at(-1 - end) === written.at(-1 - end)
  )
    end++;
  return {
    start,
    wanted: target.slice(start, target.length - end),
    typed: written.slice(start, written.length - end),
  };
}

/** Points at one slip in a word that was clearly heard, or null when it is another word. */
export function spellingHint(target: string, written: string): string | null {
  const word = target.toLowerCase();
  const typed = written.toLowerCase();
  if (word === typed || word.length < 4 || !typed) return null;
  const at = difference(word, typed);
  const you = `你写的是 ${typed}，原词是 ${word}`;
  if (at.wanted.length === 2 && at.typed === at.wanted[1] + at.wanted[0])
    return `拼写差一点：${you}，看看 ${[...at.wanted].join(" 和 ")} 的顺序。`;
  if (at.wanted.length === 1 && !at.typed)
    return `拼写差一点：${you}，少了一个字母 ${at.wanted}。`;
  if (!at.wanted && at.typed.length === 1)
    return `拼写差一点：${you}，多了一个字母 ${at.typed}。`;
  if (at.wanted.length === 1 && at.typed.length === 1)
    return `拼写差一点：${you}，第 ${at.start + 1} 个字母不对。`;
  return null;
}

const SINGULAR =
  /^(?:he|she|it|this|that|who|everyone|somebody|someone|nobody)$/;
const SEVERAL =
  /^(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|these|those|many|few|several|both|\d+)$/;
const BE =
  /^(?:am|is|are|was|were|be|been|i'm|you're|we're|they're|he's|she's|it's|not)$/;
const HAVE = /^(?:have|has|had|i've|you've|we've|they've|never|already|just)$/;
const BEFORE_ING =
  /^(?:for|of|in|on|at|by|about|without|before|after|from|with|enjoy|keep|finish|stop|mind|avoid|start|started)$/;
/**
 * Why a word ends in "s", "ed" or "ing" in this sentence, when that end was left out. Only where
 * the words before it tell: otherwise it stays a matter of spelling.
 */
export function endingReason(
  target: string,
  written: string,
  sentence: string,
): string {
  const word = target.toLowerCase();
  const typed = written.toLowerCase();
  if (typed.length < 2 || word === typed || !isFormOf(word, typed)) return "";
  const end = /(?:ing|ed|d|ies|es|s)$/.exec(word)?.[0];
  if (!end || typed.endsWith(end)) return "";
  const words = answerTokens(sentence);
  const at = words.indexOf(word);
  const [before = "", first = ""] = [words[at - 1], words[at - 2]];
  if (at < 1) return "";
  if (end.endsWith("s")) {
    if (SEVERAL.test(before) || SEVERAL.test(first))
      return `前面是 ${SEVERAL.test(before) ? before : first}，不止一个，名词要用复数 ${word}。`;
    return SINGULAR.test(before)
      ? `主语是 ${before}，说平常的事，动词要加 s：${word}。`
      : "";
  }
  if (end === "ing")
    return BE.test(before)
      ? `${before} 后面用 ${word}，表示正在做或打算做。`
      : BEFORE_ING.test(before)
        ? `${before} 后面的动词要用 ing 形式：${word}。`
        : "";
  if (HAVE.test(before)) return `${before} 后面要用过去分词 ${word}。`;
  if (BE.test(before)) return "";
  return /^(?:i|you|he|she|it|we|they)$/.test(before)
    ? `说的是过去的事，动词用过去式 ${word}。`
    : "";
}

/** Whether every wrong gap was clearly heard and only misspelled, or the words were swapped. */
export function dictationCause(
  expected: string,
  answer: string,
): "spelling" | "order" | undefined {
  const words = answerTokens(expected);
  const typed = answerTokens(answer);
  if (words.length !== typed.length || words.join(" ") === typed.join(" "))
    return undefined;
  if ([...words].sort().join(" ") === [...typed].sort().join(" "))
    return "order";
  return words.every(
    (word, i) => word === typed[i] || spellingHint(word, typed[i]),
  )
    ? "spelling"
    : undefined;
}

/**
 * A whole sentence written where only the gaps were asked for: the words that stand in the gaps,
 * so that they are judged as if written alone. Null when the sentence cannot be lined up.
 */
export const gapsOf = (sentence: string, expected: string, answer: string) =>
  lineUp(sentence, expected, answer)?.gaps ?? null;

function lineUp(sentence: string, expected: string, answer: string) {
  const words = answerTokens(sentence);
  const typed = answerTokens(answer);
  const wanted = answerTokens(expected);
  if (typed.length !== words.length || words.length <= wanted.length)
    return null;
  // The gaps are filled in the order of the sentence.
  const at: number[] = [];
  for (const [i, word] of words.entries())
    if (word === wanted[at.length]) at.push(i);
  if (at.length !== wanted.length) return null;
  const rest = words.filter((_, i) => !at.includes(i));
  const around = typed.filter((_, i) => !at.includes(i));
  const same = rest.filter((word, i) => word === around[i]).length;
  // Half of the sentence has to be there, or it is another sentence.
  if (same < rest.length * 0.5) return null;
  // Neighbouring words that differ are shown together: "next to" and "far from".
  const off: { wanted: string[]; written: string[]; end: number }[] = [];
  for (const [i, word] of words.entries()) {
    if (at.includes(i) || word === typed[i]) continue;
    const last = off[off.length - 1];
    if (last?.end === i - 1) {
      last.wanted.push(word);
      last.written.push(typed[i]);
      last.end = i;
    } else off.push({ wanted: [word], written: [typed[i]], end: i });
  }
  return {
    gaps: at.map((i) => typed[i]).join(" "),
    off: off.map(({ wanted, written }) =>
      [wanted, written].map((part) => part.join(" ").replace(/\bi\b/g, "I")),
    ),
  };
}

/**
 * A whole sentence in place of the gaps. The gaps decide the result, as if written alone. What
 * else differs is said, so that "far from" does not pass for "next to". Null when the answer
 * cannot be lined up with the sentence.
 */
export function checkWhole(
  sentence: string,
  expected: string,
  answer: string,
): { ok: boolean; gaps: string; message: string; off?: true } | null {
  const found = lineUp(sentence, expected, answer);
  if (!found) return null;
  const { ok, message } = checkDictation(expected, found.gaps, sentence);
  if (!found.off.length) return { ok, gaps: found.gaps, message };
  const rest = found.off
    .map(([wanted, written]) => `原文是 ${wanted}，你写的是 ${written}`)
    .join("；");
  return {
    ok,
    gaps: found.gaps,
    off: true,
    message: `${ok ? "空格都填对了，但整句和原文有差异" : message + "另外，空格以外也有差异"}：${rest}。`,
  };
}

/** What to fix in the typed gaps, in the order of the sentence. */
export function checkDictation(
  expected: string,
  answer: string,
  /** The whole sentence, to say why a word ends as it does. */
  sentence = "",
): { ok: boolean; message: string } {
  const words = answerTokens(expected);
  const typed = answerTokens(answer);
  if (words.join(" ") === typed.join(" "))
    return { ok: true, message: "听写正确。" };
  if (words.length === typed.length) {
    if ([...words].sort().join(" ") === [...typed].sort().join(" "))
      return { ok: false, message: "单词都听对了，检查一下填写的顺序。" };
    const wrong = words.flatMap((word, i) =>
      word === typed[i]
        ? []
        : [
            (spellingHint(word, typed[i]) ??
              `第 ${i + 1} 个空是 ${word}，你写的是 ${typed[i]}。`) +
              endingReason(word, typed[i], sentence),
          ],
    );
    return { ok: false, message: wrong.join("") };
  }
  // A slip in one word must not be reported as a missing one.
  const left = [...typed];
  const missing = words.filter((word) => {
    const at = left.findIndex(
      (item) => item === word || spellingHint(word, item),
    );
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
  const counted = `一共 ${words.length} 个空，你写了 ${typed.length} 个词。`;
  if (missing.length)
    return { ok: false, message: `${counted}漏了 ${missing.join("、")}。` };
  return {
    ok: false,
    message: left.length ? `${counted}多了 ${left.join("、")}。` : counted,
  };
}

const PRONOUN = /^(?:it|them|him|her|me|us|you|this|that)$/;
/** Verbs in the published examples whose particle may stand before or after the object. */
const SEPARABLE = [
  { verb: /^put(?:s|ting)?$/, particle: "together" },
  { verb: /^put(?:s|ting)?$/, particle: "away" },
  { verb: /^slow(?:s|ed|ing)?$/, particle: "down" },
];

/** Feedback for words put in an order other than the recording's. */
export function orderFeedback(reference: string, answer: string): string {
  const said = answerTokens(reference);
  const built = answerTokens(answer);
  for (const { verb, particle } of SEPARABLE) {
    const from = said.indexOf(particle);
    const to = built.indexOf(particle);
    const at = said.findIndex((word) => verb.test(word));
    if (at < 0 || from < 0 || to < 0 || from === to) continue;
    const rest = (words: string[], skip: number) =>
      words.filter((_, i) => i !== skip).join(" ");
    const adjacent = Math.min(from, to) === at + 1;
    const object = (from < to ? built : said).slice(at + 1, Math.max(from, to));
    if (
      rest(said, from) === rest(built, to) &&
      adjacent &&
      object.length > 0 &&
      !PRONOUN.test(object[0])
    )
      return `${said[at]} … ${particle} 这样排，英语里也说得通。这题要照原音还原，再听一遍，看 ${particle} 放在哪里。`;
  }
  return "单词都用上了，顺序和原音不同。这题要照原音还原，再听一遍对照。";
}
