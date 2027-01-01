/**
 * The short form in which a lesson is written, by hand or by the analysis service: a line for each
 * part instead of an object. It is a third as long, so the service answers in time, and it only
 * counts once `readAnalysis` has found every part in the sentence.
 */
import { AnalysisError, type RawAnalysis } from "./schema";

/** A lesson as it is written: one line for each part, its pieces set apart by "|". */
export interface Draft {
  id: string;
  group: string;
  zh: string;
  en: string;
  z: string[];
  e: string[];
  link: string[];
  /** Left out where there is only one clause. */
  c?: string[];
  type: string;
  tense: string;
  voice?: string;
  pattern: string[];
  /** name, summary, formula, here, "wrong|right|why", "English|Chinese" */
  grammar: [string, string, string, string, string, string][];
  order?: string[];
  why: string[];
  simple: string;
  others?: string[];
  notes?: string[];
  practice: string[];
}
const cut = (line: string) => line.split("|");
const parts = (lines: string[]) =>
  lines.map((line) => {
    const [name, role, pos, simple, detail = ""] = cut(line);
    const [text, clause] = name.split("#");
    return {
      text,
      role,
      pos,
      simple,
      detail,
      clause: clause ? Number(clause) : 1,
    };
  });
const LINKS = { "-": "word", ">": "order", "~": "structure" } as const;
const numbers = (text: string) => text.split(",").filter(Boolean).map(Number);
function link(line: string) {
  const [pair, note = ""] = cut(line);
  const found = /^([\d,]*)([->~])([\d,]*)$/.exec(pair.replace(/\s/g, ""));
  if (!found) throw new AnalysisError(`"${pair.slice(0, 20)}" is no link`);
  const [, zh, sign, en] = found;
  return {
    zh: numbers(zh),
    en: numbers(en),
    kind: zh && en ? LINKS[sign as keyof typeof LINKS] : "none",
    note,
  };
}
const bare = (text: string) => text.replace(/[。？！.?!]$/, "");
export function buildDraft(draft: Draft): RawAnalysis {
  const [tense, why] = cut(draft.tense);
  return {
    originalText: draft.zh,
    translation: draft.en,
    chineseSegments: parts(draft.z),
    englishSegments: parts(draft.e),
    alignments: draft.link.map(link),
    clauses: (draft.c ?? [`main|${bare(draft.zh)}|${bare(draft.en)}`]).map(
      (line) => {
        const [kind, zh, en, parent, note = ""] = cut(line);
        return { kind, zh, en, parent: parent ? Number(parent) : null, note };
      },
    ),
    sentencePatterns: draft.pattern.map((line) => {
      const [name, formula] = cut(line);
      return { name, formula };
    }),
    grammarPoints: draft.grammar.map(
      ([name, summary, formula, here, slip, example]) => {
        const [wrong, right, reason] = cut(slip);
        const [en, zh] = cut(example);
        return {
          name,
          summary,
          formula,
          here,
          mistake: slip ? { wrong, right, why: reason } : null,
          example: { en, zh },
        };
      },
    ),
    tenseAndAspect: { name: tense, why },
    voice: draft.voice ?? "主动语态",
    sentenceType: draft.type,
    wordOrderChanges: (draft.order ?? []).map((line) => {
      const [from, to, note] = cut(line);
      return { from, to, note };
    }),
    languageDifferences: draft.why.map((line) => {
      const [title, text] = cut(line);
      return { title, text };
    }),
    commonMistakes: draft.grammar
      .filter(([, , , , slip]) => slip)
      .slice(0, 3)
      .map(([, , , , slip]) => {
        const [wrong, right, reason] = cut(slip);
        return { wrong, right, why: reason };
      }),
    simpleExplanation: draft.simple,
    alternativeTranslations: (draft.others ?? []).map((line) => {
      const [en, note = ""] = cut(line);
      return { en, note };
    }),
    ambiguityNotes: draft.notes ?? [],
    practiceItems: draft.practice.map((line) => {
      const [zh, answers] = line.split(">");
      const [en, ...accepted] = cut(answers);
      return { zh, en, accepted };
    }),
  };
}
