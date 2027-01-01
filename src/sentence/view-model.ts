/** What both pages show of an analysis, so that the website and the mini program explain alike. */
import {
  CLAUSES,
  EN_ROLES,
  ROLE_EN,
  ZH_ROLES,
  linked,
  withMarks,
  type LinkKind,
  type Segment,
  type SentenceAnalysis,
  type Tone,
} from "./schema";

export interface Block {
  id: string;
  text: string;
  after: string;
  tone: Tone;
  /** "谁" in the simple view, "主语" in the other one. */
  simple: string;
  role: string;
  clause: string;
  side: "zh" | "en";
}
const blocks = (sentence: string, parts: Segment[], side: "zh" | "en") =>
  withMarks(sentence, parts).map(
    (part): Block => ({
      id: part.id,
      text: part.text,
      after: part.after,
      tone: (side === "zh" ? ZH_ROLES : EN_ROLES)[part.role],
      simple: part.simple,
      role: part.role,
      clause: part.clause,
      side,
    }),
  );
export const blocksOf = (analysis: SentenceAnalysis) => ({
  zh: blocks(analysis.originalText, analysis.chineseSegments, "zh"),
  en: blocks(analysis.translation, analysis.englishSegments, "en"),
});

export interface Detail {
  id: string;
  text: string;
  side: "zh" | "en";
  simple: string;
  role: string;
  roleEn: string;
  pos: string;
  detail: string;
  /** The parts of the other language, in their order. */
  others: string[];
  ids: string[];
  /** How the two go together where it is more than one word for another. */
  notes: string[];
  clause: string;
}
const HOW: Record<LinkKind, string> = {
  word: "",
  order: "意思直接对应，位置不一样。",
  structure: "没有单独的词对应，靠句子的结构来表达。",
  none: "另一种语言里没有对应的词。",
};
export function detailOf(
  analysis: SentenceAnalysis,
  id: string,
): Detail | null {
  const side = id.startsWith("zh") ? "zh" : "en";
  const part = (
    side === "zh" ? analysis.chineseSegments : analysis.englishSegments
  ).find((item) => item.id === id);
  if (!part) return null;
  const { ids, links } = linked(analysis, id);
  const others =
    side === "zh" ? analysis.englishSegments : analysis.chineseSegments;
  const clause = analysis.clauses.find((item) => item.id === part.clause);
  return {
    id,
    text: part.text,
    side,
    simple: part.simple,
    role: part.role,
    roleEn: side === "en" ? (ROLE_EN[part.role] ?? "") : "",
    pos: part.pos,
    detail: part.detail,
    others: others
      .filter((item) => ids.includes(item.id))
      .map(({ text }) => text),
    ids,
    notes: [
      ...new Set(
        links.map(({ kind, note }) => note || HOW[kind]).filter(Boolean),
      ),
    ],
    clause: analysis.clauses.length > 1 && clause ? CLAUSES[clause.kind] : "",
  };
}
/** The clauses of a longer sentence, the main one first. Empty where there is only one. */
export const layersOf = (analysis: SentenceAnalysis) =>
  analysis.clauses.length < 2
    ? []
    : analysis.clauses.map(({ id, kind, zh, en, note }) => ({
        id,
        name: CLAUSES[kind],
        zh,
        en,
        note,
      }));
