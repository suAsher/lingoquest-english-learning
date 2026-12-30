import { MAX_SCRIPT_CHARACTERS, MAX_SCRIPT_WORDS } from "./model";
import { scriptWords } from "./words";
import type { ScriptComparison, ScriptDifference } from "./types";

/** Word edit alignment is a transcript aid, never a pronunciation or fluency score. */
export function compareScript(
  expected: string,
  actual: string,
): ScriptComparison {
  if (
    expected.length > MAX_SCRIPT_CHARACTERS ||
    actual.length > MAX_SCRIPT_CHARACTERS
  )
    throw new Error("核对内容过长，请分段练习。");
  const left = scriptWords(expected),
    right = scriptWords(actual);
  if (left.length > MAX_SCRIPT_WORDS || right.length > MAX_SCRIPT_WORDS)
    throw new Error("核对内容超过 1500 词，请分段练习。");
  const width = right.length + 1;
  const costs = new Uint16Array((left.length + 1) * width);
  for (let i = 0; i <= left.length; i++) costs[i * width] = i;
  for (let j = 0; j <= right.length; j++) costs[j] = j;
  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      costs[i * width + j] = Math.min(
        costs[(i - 1) * width + j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
        costs[(i - 1) * width + j] + 1,
        costs[i * width + j - 1] + 1,
      );
    }
  }
  const reversed: ScriptDifference[] = [];
  let i = left.length,
    j = right.length;
  while (i > 0 || j > 0) {
    const diagonal =
      i > 0 &&
      j > 0 &&
      costs[i * width + j] ===
        costs[(i - 1) * width + j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1);
    if (diagonal) {
      reversed.push({
        kind: left[i - 1] === right[j - 1] ? "match" : "changed",
        expected: left[i - 1],
        actual: right[j - 1],
        expectedIndex: --i,
        actualIndex: --j,
      });
    } else if (
      i > 0 &&
      costs[i * width + j] === costs[(i - 1) * width + j] + 1
    ) {
      reversed.push({
        kind: "missing",
        expected: left[i - 1],
        actual: null,
        expectedIndex: --i,
        actualIndex: null,
      });
    } else {
      reversed.push({
        kind: "extra",
        expected: null,
        actual: right[j - 1],
        expectedIndex: null,
        actualIndex: --j,
      });
    }
  }
  const tokens = [...reversed].reverse();
  return {
    tokens,
    expectedWords: left.length,
    matchedWords: tokens.filter((t) => t.kind === "match").length,
    missingWords: tokens.filter((t) => t.kind === "missing").length,
    extraWords: tokens.filter((t) => t.kind === "extra").length,
    changedWords: tokens.filter((t) => t.kind === "changed").length,
  };
}

/** "$4.50", "1,200", "9:30" and "20%", each as one figure. */
const FIGURE = /[$£€¥]?\s?\d[\d,]*(?:[.:]\d+)*\s?%?/g;
const NAMED: [RegExp, string][] = [
  [/dollars?/i, "$"],
  [/pounds?/i, "£"],
  [/euros?/i, "€"],
  [/yuan/i, "¥"],
];
const figuresIn = (text: string) =>
  (text.normalize("NFKC").match(FIGURE) ?? []).map((item) =>
    item.trim().replace(/,$/, ""),
  );
const bare = (figure: string) => figure.replace(/[$£€¥,\s]/g, "");

/**
 * What the comparison by words cannot show: figures that were written differently. "$4.50" and
 * "$4 50" have the same word pieces.
 */
export function scriptNotes(expected: string, actual: string): string[] {
  const wanted = figuresIn(expected);
  if (!wanted.length) return [];
  const written = figuresIn(actual);
  if (!written.length) return [`数字还没写：${wanted.join("、")}`];
  if (wanted.map(bare).join(" ") !== written.map(bare).join(" ")) {
    const off = wanted.filter(
      (item, i) => bare(item) !== bare(written[i] ?? ""),
    );
    return [
      `金额或数字不同：原文是 ${(off.length ? off : wanted).join("、")}，你写的是 ${written.join(" ")}`,
    ];
  }
  const lost = NAMED.filter(
    ([word, sign]) =>
      expected.includes(sign) && !actual.includes(sign) && !word.test(actual),
  ).map(([, sign]) => sign);
  return lost.length ? [`少了货币符号 ${lost.join("、")}`] : [];
}
