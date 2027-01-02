/** What both pages show of an analysis, so that the website and the mini program explain alike. */
import {
  CLAUSES,
  EN_ROLES,
  INNER,
  ROLE_EN,
  ZH_ROLES,
  withMarks,
  type LinkKind,
  type Phrase,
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
  phrase: string;
}
/** What governs an object within a phrase: "bring" for "keys" in "to bring my keys". */
function roleOf(part: Segment, parts: Segment[]): string {
  if (!part.phrase || part.role !== "宾语") return part.role;
  const head = parts
    .slice(0, parts.indexOf(part))
    .filter(
      ({ phrase, role }) => phrase === part.phrase && INNER.includes(role),
    )
    .pop();
  if (!head) return part.role;
  return /^[a-z]/i.test(head.text)
    ? `${head.text.replace(/^to /, "")} 的宾语`
    : `${head.text}的宾语`;
}
const blocks = (sentence: string, parts: Segment[], side: "zh" | "en") =>
  withMarks(sentence, parts).map(
    (part, i): Block => ({
      id: part.id,
      text: part.text,
      after: part.after,
      tone: (side === "zh" ? ZH_ROLES : EN_ROLES)[part.role],
      simple: part.simple,
      role: roleOf(parts[i], parts),
      clause: part.clause,
      side,
      phrase: part.phrase ?? "",
    }),
  );
export const blocksOf = (analysis: SentenceAnalysis) => ({
  zh: blocks(analysis.originalText, analysis.chineseSegments, "zh"),
  en: blocks(analysis.translation, analysis.englishSegments, "en"),
});

/** The blocks in a row, those of one phrase together, so that the phrase can show its own role. */
export interface Row<T> {
  key: string;
  phrase: Phrase | null;
  blocks: T[];
}
export function rowsOf<T extends { id: string; phrase: string }>(
  blocks: T[],
  phrases: Phrase[] = [],
): Row<T>[] {
  const rows: Row<T>[] = [];
  for (const block of blocks) {
    const last = rows[rows.length - 1];
    if (block.phrase && last?.phrase?.id === block.phrase)
      last.blocks.push(block);
    else
      rows.push({
        key: block.id,
        phrase: phrases.find(({ id }) => id === block.phrase) ?? null,
        blocks: [block],
      });
  }
  return rows;
}

/** How a part goes with the other language. Only the first two are a translation of each other. */
export interface Relation {
  kind: LinkKind;
  label: string;
  /** The parts of the other language, in their order. */
  others: string;
  note: string;
}
export interface Detail {
  id: string;
  text: string;
  side: "zh" | "en";
  simple: string;
  role: string;
  roleEn: string;
  pos: string;
  detail: string;
  relations: Relation[];
  /** What means the same over there, and what only belongs to the same structure. */
  ids: string[];
  kin: string[];
  clause: string;
  phrase: Phrase | null;
}
const LABELS: Record<Exclude<LinkKind, "none">, string> = {
  word: "意思对应",
  order: "意思对应，位置变了",
  structure: "结构对应，不是一个词对一个词",
};
export function detailOf(
  analysis: SentenceAnalysis,
  id: string,
): Detail | null {
  const side = id.startsWith("zh") ? "zh" : "en";
  const other = side === "zh" ? "en" : "zh";
  const parts =
    side === "zh" ? analysis.chineseSegments : analysis.englishSegments;
  const part = parts.find((item) => item.id === id);
  if (!part) return null;
  const across =
    side === "zh" ? analysis.englishSegments : analysis.chineseSegments;
  const links = analysis.alignments.filter((link) => link[side].includes(id));
  const relations = links.map(
    ({ kind, note, [other]: to }): Relation => ({
      kind,
      label:
        kind === "none"
          ? side === "zh"
            ? "中文特有，英语里没有对应的词"
            : "英语要补上，中文里没有对应的词"
          : LABELS[kind],
      others: across
        .filter((item) => to.includes(item.id))
        .map(({ text }) => text)
        .join(" … "),
      note,
    }),
  );
  const reached = (structure: boolean) => [
    ...new Set(
      links
        .filter(({ kind }) => (kind === "structure") === structure)
        .flatMap((link) => link[other]),
    ),
  ];
  const ids = reached(false);
  const clause = analysis.clauses.find((item) => item.id === part.clause);
  return {
    id,
    text: part.text,
    side,
    simple: part.simple,
    role: roleOf(part, parts),
    roleEn: side === "en" ? (ROLE_EN[part.role] ?? "") : "",
    pos: part.pos,
    detail: part.detail,
    relations,
    ids,
    kin: reached(true).filter((item) => !ids.includes(item)),
    clause: analysis.clauses.length > 1 && clause ? CLAUSES[clause.kind] : "",
    phrase: analysis.phrases?.find((item) => item.id === part.phrase) ?? null,
  };
}
/** "I homework finished" in the order of the Chinese: single words, so it never reads as English. */
export const ordersOf = (analysis: SentenceAnalysis) =>
  analysis.wordOrderChanges.map(({ from, to, note, right }) => ({
    words: right ? [] : from.replace(/[.,?!]/g, "").split(/\s+/),
    from: right ? from : "",
    to,
    note,
  }));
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
