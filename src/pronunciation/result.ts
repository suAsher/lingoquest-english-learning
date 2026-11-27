import type {
  PronunciationCapabilities,
  PronunciationRequest,
  PronunciationResult,
  PronunciationWord,
} from "./types";
import { scriptWords } from "../scripts/words";

const object = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const score = (value: unknown) =>
  value === null ||
  (typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100);
const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length <= max;
const consentMatches = (provider: unknown, consent: unknown) =>
  (provider === "azure" && consent === "azure-pronunciation-v1") ||
  (provider === "local" && consent === "local-pronunciation-v1");
const comparisonStatus = (value: unknown) =>
  ["matched", "review", "uncertain"].includes(value as string);
function phonemeTokens(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every(
      (token) =>
        typeof token === "string" &&
        token.length <= 30 &&
        Boolean(token.trim()) &&
        !/[\u0000-\u001f\u007f]/.test(token),
    )
  );
}
function validLocalWord(value: unknown): boolean {
  if (
    !validWord(value) ||
    value.accuracy !== null ||
    value.phonemes.length !== 0
  )
    return false;
  return (
    value.comparison === undefined ||
    (object(value.comparison) &&
      comparisonStatus(value.comparison.status) &&
      phonemeTokens(value.comparison.expected) &&
      phonemeTokens(value.comparison.heard) &&
      (value.comparison.status !== "matched" ||
        (value.errorType === "None" &&
          value.comparison.expected.length > 0 &&
          value.comparison.expected.join("\0") ===
            value.comparison.heard.join("\0"))))
  );
}
export function validCapabilities(
  value: unknown,
): value is PronunciationCapabilities {
  return (
    object(value) &&
    typeof value.enabled === "boolean" &&
    consentMatches(value.provider, value.consentVersion) &&
    value.locale === "en-US" &&
    value.maxSeconds === 30 &&
    value.maxReferenceChars === 500 &&
    value.maxWords === 60 &&
    [null, "not_configured", "quota_reached"].includes(value.reason as null)
  );
}
function validWord(value: unknown): value is PronunciationWord {
  return (
    object(value) &&
    text(value.word, 100) &&
    Boolean((value.word as string).trim()) &&
    score(value.accuracy) &&
    ["None", "Mispronunciation", "Omission", "Insertion", "Unknown"].includes(
      value.errorType as string,
    ) &&
    Array.isArray(value.phonemes) &&
    value.phonemes.length <= 100 &&
    value.phonemes.every(
      (p) => object(p) && text(p.phoneme, 30) && score(p.accuracy),
    )
  );
}
export function validResult(
  value: unknown,
  request: PronunciationRequest,
): value is PronunciationResult {
  return (
    object(value) &&
    value.id === request.requestId &&
    value.referenceText === request.referenceText &&
    value.kind === request.kind &&
    consentMatches(value.provider, request.consentVersion) &&
    value.locale === "en-US" &&
    ["assessed", "unrecognized"].includes(value.status as string) &&
    text(value.recognizedText, 2000) &&
    object(value.scores) &&
    ["accuracy", "fluency", "completeness", "pronunciation"].every((name) =>
      score((value.scores as Record<string, unknown>)[name]),
    ) &&
    Array.isArray(value.words) &&
    value.words.length <= 120 &&
    value.words.every(validWord) &&
    (value.provider !== "local" ||
      (Object.values(value.scores).every((value) => value === null) &&
        object(value.comparison) &&
        comparisonStatus(value.comparison.status) &&
        value.comparison.method === "phoneme-comparison-v1" &&
        value.words.every(validLocalWord)))
  );
}
function targetWords(value: string): string[] {
  return (
    value.match(
      /[\p{Script=Latin}\p{M}\d]+(?:['’][\p{Script=Latin}\p{M}\d]+)*/gu,
    ) ?? []
  );
}
export function targetKind(value: string): "word" | "sentence" {
  return targetWords(value).length === 1 ? "word" : "sentence";
}
export function targetIssue(value: string, kind: "word" | "sentence"): string {
  const words = targetWords(value),
    count = words.length;
  if (!value.trim()) return "请先选择一个英文单词或短句。";
  if (value.length > 500 || count > 60)
    return "这段内容较长，请先拆成短句再跟读；每次最多 30 秒。";
  if (words.some((word) => word.length > 100))
    return "单词过长，请检查文字或拆开练习。";
  if (/[\u0000-\u001f\u007f]/.test(value))
    return "请去掉换行或不可见字符，再选择短句跟读。";
  if (!/[a-z]/i.test(value) || count === 0)
    return "请先选择一个英文单词或短句。";
  if (kind === "word" && count !== 1)
    return "请选择一个单词，或按短句进行跟读。";
  return "";
}
export function resultSummary(result: PronunciationResult): string {
  if (result.provider === "local") return localSummary(result);
  if (
    result.status !== "assessed" ||
    result.scores.accuracy === null ||
    !scriptWords(result.recognizedText).length ||
    !result.words.length ||
    result.words.some((w) => w.errorType === "Unknown") ||
    (result.kind === "sentence" && result.scores.completeness === null)
  )
    return "暂无法判断";
  if (
    scriptWords(result.referenceText).join(" ") !==
    scriptWords(result.recognizedText).join(" ")
  )
    return "建议重练";
  if (
    result.scores.accuracy < 80 ||
    (result.kind === "sentence" && result.scores.completeness! < 90) ||
    result.words.some(
      (w) => w.errorType !== "None" || (w.accuracy !== null && w.accuracy < 80),
    )
  )
    return "建议重练";
  return result.words.some((w) => w.accuracy === null)
    ? "暂无法判断"
    : "本次较清楚";
}
function localSummary(result: PronunciationResult): string {
  if (
    result.status !== "assessed" ||
    !result.words.length ||
    !result.comparison ||
    result.comparison.status === "uncertain"
  )
    return "本次暂无法判断";
  if (
    result.comparison.status === "review" ||
    result.words.some(
      (word) =>
        ["Mispronunciation", "Omission", "Insertion"].includes(
          word.errorType,
        ) || word.comparison?.status === "review",
    )
  )
    return "这些地方再读一遍";
  if (
    result.words.some(
      (word) =>
        word.errorType === "Unknown" ||
        word.comparison?.status !== "matched" ||
        !word.comparison.expected.length ||
        !word.comparison.heard.length,
    )
  )
    return "本次暂无法判断";
  return "本次读音匹配";
}
export const wordIssue: Record<PronunciationWord["errorType"], string> = {
  None: "未标出发音问题",
  Mispronunciation: "发音需要重练",
  Omission: "可能漏读",
  Insertion: "可能多读",
  Unknown: "暂无法判断",
};
