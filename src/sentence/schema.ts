/**
 * One Chinese sentence, its English and how the two are built. The lessons that come with the app
 * and the answers of the analysis service have the same shape and pass the same check, so a page
 * never shows a part that is not in the sentence or a link that leads nowhere.
 */
export const MAX_SENTENCE = 150;

/** What a part does in the sentence, by colour. A label always stands next to the colour. */
export type Tone =
  | "subject"
  | "verb"
  | "object"
  | "state"
  | "adverbial"
  | "modifier"
  | "complement"
  | "helper";
export const ZH_ROLES: Record<string, Tone> = {
  主语: "subject",
  谓语: "verb",
  谓语中心: "verb",
  宾语: "object",
  间接宾语: "object",
  直接宾语: "object",
  兼语: "object",
  定语: "modifier",
  状语: "adverbial",
  时间状语: "adverbial",
  地点状语: "adverbial",
  否定状语: "adverbial",
  补语: "complement",
  结果补语: "complement",
  程度补语: "complement",
  状态补语: "complement",
  趋向补语: "complement",
  数量补语: "complement",
  语气助词: "helper",
  结构助词: "helper",
  动态助词: "helper",
  介词: "helper",
  关联词: "helper",
  省略成分: "helper",
  礼貌用语: "helper",
  // Only inside a phrase: there the verb is no predicate of the sentence.
  动词: "verb",
  中心语: "object",
};
export const EN_ROLES: Record<string, Tone> = {
  主语: "subject",
  形式主语: "subject",
  真正主语: "subject",
  谓语动词: "verb",
  系动词: "verb",
  宾语: "object",
  直接宾语: "object",
  间接宾语: "object",
  形式宾语: "object",
  表语: "state",
  宾语补足语: "complement",
  定语: "modifier",
  状语: "adverbial",
  时间状语: "adverbial",
  地点状语: "adverbial",
  助动词: "helper",
  情态动词: "helper",
  否定词: "helper",
  引导词: "helper",
  省略成分: "helper",
  连接词: "helper",
  礼貌用语: "helper",
  // Only inside a phrase, which as a whole has a role of its own.
  不定式: "verb",
  动名词: "verb",
  动词原形: "verb",
  介词: "helper",
};
/** Parts that are nothing in the sentence by themselves. */
export const INNER = ["动词", "中心语", "不定式", "动名词", "动词原形", "介词"];
export const ROLE_EN: Record<string, string> = {
  主语: "Subject",
  形式主语: "Empty subject",
  真正主语: "Real subject",
  谓语动词: "Verb",
  系动词: "Linking verb",
  宾语: "Object",
  直接宾语: "Direct object",
  间接宾语: "Indirect object",
  形式宾语: "Empty object",
  表语: "Subject complement",
  宾语补足语: "Object complement",
  定语: "Modifier",
  状语: "Adverbial",
  时间状语: "Adverbial of time",
  地点状语: "Adverbial of place",
  助动词: "Auxiliary verb",
  情态动词: "Modal verb",
  否定词: "Negative",
  引导词: "Linking word",
  省略成分: "Left out",
  连接词: "Conjunction",
  礼貌用语: "Polite phrase",
  不定式: "Infinitive",
  动名词: "Gerund",
  动词原形: "Base verb",
  介词: "Preposition",
};
export const CLAUSES = {
  main: "主句",
  object: "宾语从句",
  attributive: "定语从句",
  adverbial: "状语从句",
  subject: "主语从句",
  predicative: "表语从句",
  nonfinite: "非谓语结构",
  coordinate: "并列分句",
} as const;
export type ClauseKind = keyof typeof CLAUSES;
export const SENTENCE_TYPES = [
  "陈述句",
  "否定句",
  "一般疑问句",
  "特殊疑问句",
  "反意疑问句",
  "祈使句",
  "感叹句",
] as const;
export const VOICES = ["主动语态", "被动语态"] as const;

export interface Segment {
  id: string;
  text: string;
  start: number;
  end: number;
  /** The kind of word or phrase: 代词, 形容词, 介词短语. Never the same thing as its role. */
  pos: string;
  role: string;
  /** What it answers, in plain words: "谁", "什么时候". */
  simple: string;
  /** Its job, and why it stands here. */
  detail: string;
  clause: string;
  /** The clause this part belongs to hangs on that one. */
  parent: string | null;
  /** The phrase it is a part of. Then the role is its job within that phrase. */
  phrase?: string;
}
/** Parts that do one job together: "to bring my keys" is the object of "forgot". */
export interface Phrase {
  id: string;
  side: "zh" | "en";
  text: string;
  /** 不定式短语, 介词短语 */
  kind: string;
  role: string;
  /** What it says and what it hangs on, in plain words. */
  note: string;
  parts: string[];
}
export type LinkKind = "word" | "order" | "structure" | "none";
export interface Alignment {
  zh: string[];
  en: string[];
  kind: LinkKind;
  note: string;
}
export interface Clause {
  id: string;
  kind: ClauseKind;
  zh: string;
  en: string;
  parent: string | null;
  note: string;
}
export interface GrammarPoint {
  name: string;
  summary: string;
  formula: string;
  /** How it is used in this very sentence. */
  here: string;
  mistake: { wrong: string; right: string; why: string } | null;
  example: { en: string; zh: string };
}
export interface PracticeItem {
  zh: string;
  en: string;
  /** Other right answers. */
  accepted: string[];
}
export interface SentenceAnalysis {
  originalText: string;
  translation: string;
  chineseSegments: Segment[];
  englishSegments: Segment[];
  /** Left out where no part is made of several. */
  phrases?: Phrase[];
  alignments: Alignment[];
  clauses: Clause[];
  sentencePatterns: { name: string; formula: string }[];
  grammarPoints: GrammarPoint[];
  tenseAndAspect: { name: string; why: string };
  voice: string;
  sentenceType: string;
  /** `right` marks a starting point that is good English itself. */
  wordOrderChanges: {
    from: string;
    to: string;
    note: string;
    right?: boolean;
  }[];
  /** "为什么英语这样说". */
  languageDifferences: { title: string; text: string }[];
  commonMistakes: { wrong: string; right: string; why: string }[];
  simpleExplanation: string;
  alternativeTranslations: { en: string; note: string }[];
  ambiguityNotes: string[];
  practiceItems: PracticeItem[];
}

/** As it is written by hand or by the service: no positions, which are counted here. */
export interface RawSegment {
  text: string;
  role: string;
  pos: string;
  simple: string;
  detail?: string;
  clause?: number;
}
export interface RawAnalysis extends Omit<
  SentenceAnalysis,
  "chineseSegments" | "englishSegments" | "alignments" | "clauses" | "phrases"
> {
  /** First and last part, numbered from 1. */
  phrases?: {
    side: "zh" | "en";
    from: number;
    to: number;
    kind: string;
    role: string;
    note: string;
  }[];
  chineseSegments: RawSegment[];
  englishSegments: RawSegment[];
  /** Numbers from 1, in the order of the parts. */
  alignments: { zh: number[]; en: number[]; kind: string; note?: string }[];
  clauses: {
    kind: string;
    zh: string;
    en: string;
    parent?: number | null;
    note?: string;
  }[];
}

export class AnalysisError extends Error {}
const fail = (reason: string): never => {
  throw new AnalysisError(reason);
};
const text = (value: unknown, name: string, max: number, min = 1): string => {
  if (typeof value !== "string") return fail(`${name} is no text`);
  const clean = value
    .normalize("NFC")
    .replace(
      /[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\ufeff]/g,
      "",
    )
    .trim();
  if (clean.length < min || clean.length > max)
    fail(`${name} has ${clean.length} characters`);
  return clean;
};
const list = (
  value: unknown,
  name: string,
  max: number,
  min = 0,
): unknown[] => {
  if (!Array.isArray(value) || value.length < min || value.length > max)
    return fail(`${name} is no list of ${min} to ${max}`);
  return value;
};
const record = (value: unknown, name: string): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail(`${name} is no object`);
/** Letters, figures and Chinese characters. Marks and spaces may stay outside the parts. */
const COUNTS = /[\p{L}\p{N}]/u;

/** Finds every part in the sentence, in order, and sees that nothing is left out. */
function place(
  sentence: string,
  raw: unknown,
  side: "zh" | "en",
  clauses: Clause[],
): Segment[] {
  const roles = side === "zh" ? ZH_ROLES : EN_ROLES;
  let from = 0;
  const found = list(raw, `${side} parts`, 40, 1).map((item, i): Segment => {
    const part = record(item, `${side} part ${i + 1}`);
    const own = text(part.text, `${side} part ${i + 1}`, 120);
    const role = text(part.role, "role", 12);
    if (!Object.hasOwn(roles, role)) fail(`${role} is no ${side} role`);
    const start = sentence.indexOf(own, from);
    if (start < 0) fail(`"${own}" is not in the sentence after ${from}`);
    if (COUNTS.test(sentence.slice(from, start)))
      fail(`"${sentence.slice(from, start)}" is in no part`);
    from = start + own.length;
    const at =
      part.clause === undefined || part.clause === null ? 1 : part.clause;
    const clause = clauses[Number(at) - 1];
    if (!clause) fail(`there is no clause ${String(at)}`);
    return {
      id: `${side}${i + 1}`,
      text: own,
      start,
      end: from,
      pos: text(part.pos, "pos", 20),
      role,
      simple: text(part.simple, "simple", 40),
      detail: text(part.detail ?? "", "detail", 300, 0),
      clause: clause.id,
      parent: clause.parent,
    };
  });
  if (COUNTS.test(sentence.slice(from)))
    fail(`"${sentence.slice(from)}" is in no part`);
  return found;
}

/** Parts that belong together. A part is in one phrase at most, and a phrase has no gaps. */
function phrasesOf(
  raw: unknown,
  sides: { zh: [string, Segment[]]; en: [string, Segment[]] },
): Phrase[] {
  return list(raw ?? [], "phrases", 8).map((item, i): Phrase => {
    const one = record(item, "phrase");
    const side =
      one.side === "zh" || one.side === "en" ? one.side : fail("side");
    const [sentence, all] = sides[side];
    const parts = all.slice(Number(one.from) - 1, Number(one.to));
    if (
      parts.length < 2 ||
      parts.length !== Number(one.to) - Number(one.from) + 1
    )
      fail("a phrase of less than two parts");
    const id = `p${i + 1}`;
    for (const part of parts) {
      if (part.phrase) fail(`${part.text} is in two phrases`);
      part.phrase = id;
    }
    const role = text(one.role, "phrase role", 12);
    if (
      !Object.hasOwn(side === "zh" ? ZH_ROLES : EN_ROLES, role) ||
      INNER.includes(role)
    )
      fail(`${role} is no role of a phrase`);
    return {
      id,
      side,
      text: sentence.slice(parts[0].start, parts[parts.length - 1].end),
      kind: text(one.kind, "phrase kind", 12),
      role,
      note: text(one.note, "phrase note", 120),
      parts: parts.map((part) => part.id),
    };
  });
}

const LINKS: LinkKind[] = ["word", "order", "structure", "none"];
function links(raw: unknown, zh: Segment[], en: Segment[]): Alignment[] {
  const found = list(raw, "alignments", 60, 1).map((item): Alignment => {
    const link = record(item, "alignment");
    const ids = (value: unknown, side: Segment[], name: string) =>
      [...new Set(list(value, name, 20))].map(
        (at) =>
          side[Number(at) - 1]?.id ?? fail(`${name} ${String(at)} is no part`),
      );
    const kind = LINKS.find((one) => one === link.kind) ?? fail("no link kind");
    const from = ids(link.zh, zh, "zh");
    const to = ids(link.en, en, "en");
    if (!from.length && !to.length) fail("an empty link");
    if (from.length && to.length ? kind === "none" : kind !== "none")
      fail("a link of the wrong kind");
    return {
      zh: from,
      en: to,
      kind,
      note: text(link.note ?? "", "note", 200, 0),
    };
  });
  // Every part leads somewhere or says that it has no counterpart.
  for (const part of [...zh, ...en])
    if (
      !found.some(
        (link) => link.zh.includes(part.id) || link.en.includes(part.id),
      )
    )
      fail(`${part.text} has no link`);
  return found;
}

const pairs = (raw: unknown, name: string, max: number) =>
  list(raw ?? [], name, max).map((item) => {
    const one = record(item, name);
    return {
      wrong: text(one.wrong, "wrong", 200),
      right: text(one.right, "right", 200),
      why: text(one.why, "why", 300),
    };
  });
const ENGLISH = /^[\p{Script=Latin}\p{N}\p{P}\p{S}\s]+$/u;
const english = (value: unknown, name: string, max = 300) => {
  const said = text(value, name, max);
  return ENGLISH.test(said) && /[a-z]/i.test(said)
    ? said
    : fail(`${name} is not English`);
};
export const sameSentence = (a: string, b: string) => {
  const key = (value: string) =>
    [...value.normalize("NFKC").toLowerCase()]
      .filter((c) => COUNTS.test(c))
      .join("");
  return key(a) === key(b);
};

/**
 * Checks an analysis against the sentence it was asked for and fills in ids and positions. `given`
 * is the English the learner already had: then nothing but that very sentence may be explained.
 */
export function readAnalysis(
  raw: unknown,
  asked: { zh?: string; en?: string } = {},
): SentenceAnalysis {
  const value = record(raw, "analysis");
  const originalText = text(value.originalText, "original", 400);
  const translation = english(value.translation, "translation", 600);
  if (asked.zh && !sameSentence(asked.zh, originalText))
    fail("another Chinese sentence than asked");
  if (asked.en && !sameSentence(asked.en, translation))
    fail("another English sentence than given");
  const clauseList = list(value.clauses, "clauses", 8, 1);
  const clauses = clauseList.map((item, i): Clause => {
    const clause = record(item, "clause");
    const kind = clause.kind as ClauseKind;
    if (!Object.hasOwn(CLAUSES, String(kind))) fail("no such clause");
    const parent = clause.parent ?? null;
    if (
      parent !== null &&
      (!Number.isInteger(parent) ||
        Number(parent) < 1 ||
        Number(parent) > clauseList.length ||
        Number(parent) === i + 1)
    )
      fail("a clause hangs on nothing");
    const own = {
      zh: text(clause.zh, "clause zh", 300, 0),
      en: text(clause.en, "clause en", 400),
    };
    if (!sameIn(translation, own.en))
      fail("a clause is not in the translation");
    return {
      id: `c${i + 1}`,
      kind,
      ...own,
      parent: parent === null ? null : `c${Number(parent)}`,
      note: text(clause.note ?? "", "clause note", 200, 0),
    };
  });
  if (!clauses.some(({ kind }) => kind === "main")) fail("no main clause");
  if (
    clauses.some(
      ({ kind, parent }) => kind !== "main" && kind !== "coordinate" && !parent,
    )
  )
    fail("a clause hangs on nothing");
  const zh = place(originalText, value.chineseSegments, "zh", clauses);
  const en = place(translation, value.englishSegments, "en", clauses);
  const phrases = phrasesOf(value.phrases, {
    zh: [originalText, zh],
    en: [translation, en],
  });
  const tense = record(value.tenseAndAspect, "tense");
  const sentenceType = text(value.sentenceType, "type", 10);
  if (!(SENTENCE_TYPES as readonly string[]).includes(sentenceType))
    fail("no such type");
  const voice = text(value.voice, "voice", 10);
  if (!(VOICES as readonly string[]).includes(voice)) fail("no such voice");
  return {
    originalText,
    translation,
    chineseSegments: zh,
    englishSegments: en,
    ...(phrases.length ? { phrases } : {}),
    alignments: links(value.alignments, zh, en),
    clauses,
    sentencePatterns: list(value.sentencePatterns, "patterns", 4, 1).map(
      (item) => {
        const one = record(item, "pattern");
        return {
          name: text(one.name, "pattern", 30),
          formula: text(one.formula, "formula", 120),
        };
      },
    ),
    grammarPoints: list(value.grammarPoints, "grammar", 8, 1).map(
      (item): GrammarPoint => {
        const one = record(item, "grammar");
        const example = record(one.example, "example");
        return {
          name: text(one.name, "grammar name", 40),
          summary: text(one.summary, "summary", 200),
          formula: text(one.formula, "formula", 160),
          here: text(one.here, "here", 300),
          mistake: one.mistake ? pairs([one.mistake], "mistake", 1)[0] : null,
          example: {
            en: english(example.en, "example"),
            zh: text(example.zh, "example zh", 200),
          },
        };
      },
    ),
    tenseAndAspect: {
      name: text(tense.name, "tense", 30),
      why: text(tense.why, "tense why", 300),
    },
    voice,
    sentenceType,
    wordOrderChanges: list(value.wordOrderChanges ?? [], "order", 5).map(
      (item) => {
        const one = record(item, "order");
        return {
          from: text(one.from, "from", 200),
          to: text(one.to, "to", 200),
          note: text(one.note, "order note", 300),
          ...(one.right === true ? { right: true } : {}),
        };
      },
    ),
    languageDifferences: list(
      value.languageDifferences,
      "differences",
      8,
      1,
    ).map((item) => {
      const one = record(item, "difference");
      return {
        title: text(one.title, "title", 60),
        text: text(one.text, "difference", 400),
      };
    }),
    commonMistakes: pairs(value.commonMistakes, "mistakes", 5),
    simpleExplanation: text(value.simpleExplanation, "explanation", 300),
    alternativeTranslations: list(
      value.alternativeTranslations ?? [],
      "others",
      5,
    ).map((item) => {
      const one = record(item, "other");
      return {
        en: english(one.en, "other"),
        note: text(one.note ?? "", "other note", 200, 0),
      };
    }),
    ambiguityNotes: list(value.ambiguityNotes ?? [], "notes", 4).map((item) =>
      text(item, "note", 300),
    ),
    practiceItems: list(value.practiceItems ?? [], "practice", 4).map(
      (item): PracticeItem => {
        const one = record(item, "practice");
        return {
          zh: text(one.zh, "practice zh", 100),
          en: english(one.en, "practice en", 200),
          accepted: list(one.accepted ?? [], "accepted", 6).map((other) =>
            english(other, "accepted", 200),
          ),
        };
      },
    ),
  };
}
const plainWords = (value: string) =>
  (value.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
const sameIn = (whole: string, part: string) =>
  // "I was cooking … home" names a clause that another one interrupts.
  part
    .split(/…|\.\.\./)
    .every(
      (piece) =>
        ` ${plainWords(whole)} `.includes(` ${plainWords(piece)} `) ||
        !plainWords(piece),
    );

/** What the learner typed, or why it cannot be analysed yet. */
export function readInput(
  value: string,
): { ok: true; zh: string } | { ok: false; message: string } {
  const clean = value.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!clean) return { ok: false, message: "先写一句你想用英语表达的话。" };
  const chinese = clean.match(/\p{Script=Han}/gu)?.length ?? 0;
  if (!COUNTS.test(clean))
    return { ok: false, message: "只有标点，还看不出你想说什么。" };
  if (!chinese)
    return { ok: false, message: "请用中文写，英文专有名词可以夹在里面。" };
  if ([...clean].length > MAX_SENTENCE)
    return {
      ok: false,
      message: `最多 ${MAX_SENTENCE} 个字，现在有 ${[...clean].length} 个。拆成两句试试。`,
    };
  return { ok: true, zh: clean };
}

/** The parts of the other language that a part goes with, and how. */
export function linked(
  analysis: SentenceAnalysis,
  id: string,
): { ids: string[]; links: Alignment[] } {
  const links = analysis.alignments.filter(
    ({ zh, en }) => zh.includes(id) || en.includes(id),
  );
  const other = id.startsWith("zh") ? "en" : "zh";
  return { ids: [...new Set(links.flatMap((link) => link[other]))], links };
}
/** What stands between the parts, so that the sentence reads as it was written. */
export function withMarks(
  sentence: string,
  parts: Segment[],
): (Segment & { after: string })[] {
  return parts.map((part, i) => ({
    ...part,
    after: sentence
      .slice(part.end, parts[i + 1]?.start ?? sentence.length)
      .trim(),
  }));
}
