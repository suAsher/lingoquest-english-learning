/** What the server needs: the same check as on the page, and two lessons to show the shape. */
import { buildDraft, type Draft } from "./draft";
import { basic } from "./library-basic";
import { more } from "./library-more";
import { AnalysisError, readAnalysis, type SentenceAnalysis } from "./schema";

export {
  AnalysisError,
  CLAUSES,
  EN_ROLES,
  INNER,
  MAX_SENTENCE,
  SENTENCE_TYPES,
  VOICES,
  ZH_ROLES,
  readInput,
} from "./schema";

const pick = (id: string) => {
  const {
    id: _id,
    group: _group,
    ...draft
  } = [...basic, ...more].find((item) => item.id === id)!;
  return draft;
};
export const EXAMPLE_DRAFTS = ["busy", "if-rain"].map(pick);

/** These only colour a sentence. However the service links them, they are no translation of a word. */
const PARTICLE = /^(?:吗|呢|吧|了|着|过|啊|呀|嘛)$/;
const strings = (value: unknown, name: string, max: number): string[] => {
  if (
    !Array.isArray(value) ||
    value.length > max ||
    value.some((item) => typeof item !== "string" || item.length > 600)
  )
    throw new AnalysisError(`${name} is no list of lines`);
  return value as string[];
};
/** The answer of the service as a checked analysis of exactly the sentence that was asked. */
export function analysisFrom(
  raw: unknown,
  asked: { zh?: string; en?: string },
): SentenceAnalysis {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new AnalysisError("no object");
  const value = raw as Record<string, unknown>;
  const line = (name: string) => {
    if (typeof value[name] !== "string")
      throw new AnalysisError(`${name} is missing`);
    return value[name] as string;
  };
  const zhParts = strings(value.z, "z", 40);
  const draft: Draft = {
    id: "",
    group: "",
    zh: line("zh"),
    en: line("en"),
    z: zhParts,
    e: strings(value.e, "e", 40),
    link: strings(value.link, "link", 60).map((item) => {
      const [, zh, en] = /^(\d+)-(\d[\d,]*)/.exec(item) ?? [];
      const word = zh && zhParts[Number(zh) - 1]?.split(/[|#]/)[0];
      return en && word && PARTICLE.test(word)
        ? item.replace(/^(\d+)-/, "$1~")
        : item;
    }),
    ...(value.c ? { c: strings(value.c, "c", 8) } : {}),
    type: line("type"),
    tense: line("tense"),
    ...(typeof value.voice === "string" ? { voice: value.voice } : {}),
    pattern: strings(value.pattern, "pattern", 4),
    grammar: (Array.isArray(value.grammar) ? value.grammar : []).map((item) => {
      const fields = strings(item, "grammar", 6);
      if (fields.length !== 6) throw new AnalysisError("grammar has gaps");
      return fields as Draft["grammar"][number];
    }),
    order: strings(value.order ?? [], "order", 5),
    why: strings(value.why, "why", 8),
    simple: line("simple"),
    others: strings(value.others ?? [], "others", 5),
    notes: strings(value.notes ?? [], "notes", 4),
    practice: strings(value.practice ?? [], "practice", 4),
  };
  return readAnalysis(buildDraft(draft), asked);
}
