import type {
  ScriptAttempt,
  ScriptDocument,
  ScriptInput,
  ScriptStudy,
} from "./types";
import { scriptWords } from "./words";

export const MAX_SCRIPTS = 20;
export const MAX_SCRIPT_CHARACTERS = 10_000;
export const MAX_SCRIPT_WORDS = 1_500;
export const MAX_SCRIPT_SENTENCES = 200;
export const MAX_SCRIPT_ATTEMPTS = 20;
export const SCRIPT_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const INVALID = "讲稿格式无效，请检查标题、英文正文和练习记录。";
function invalid(): never {
  throw new Error(INVALID);
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function boundedString(value: unknown, max: number): string {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
  )
    invalid();
  const clean = value.replace(/\r\n?/g, "\n").trim();
  if (!clean.length) invalid();
  return clean;
}
function integer(value: unknown, min: number, max: number): number {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    invalid();
  return value;
}
function stamp(value: unknown): string {
  if (
    typeof value !== "string" ||
    value.length !== 24 ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    invalid();
  return value;
}
export function countWords(text: string): number {
  return scriptWords(text).length;
}
export function emptyStudy(): ScriptStudy {
  return { sentenceChecks: [], focusSentences: [], attempts: [] };
}

function isAbbreviation(text: string, index: number): boolean {
  if (/\d/.test(text[index - 1] ?? "") && /\d/.test(text[index + 1] ?? ""))
    return true;
  const before = text.slice(0, index + 1);
  const token = before.match(/\b(?:[A-Z]\.)+$/)?.[0];
  const next = text.slice(index + 1).trimStart();
  if (
    token &&
    ((token.length === 2 && /^[A-Z]/.test(next)) ||
      (token.length > 2 && /^[a-z]/.test(next)))
  )
    return true;
  return (
    /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|e\.g|i\.e)\.$/i.test(before) &&
    next.length > 0
  );
}
/** Where the stored numbering breaks the text. Saved marks and attempts depend on it. */
function scriptBreaks(source: string): number[] {
  const breaks = Array.from(source.matchAll(/[.!?]+["'”’\])]*|\n+/g)).filter(
    (match) => {
      if (match[0].startsWith("\n")) return true;
      const end = match.index + match[0].length;
      if (end < source.length && !/\s/.test(source[end])) return false;
      return !(match[0] === "." && isAbbreviation(source, match.index));
    },
  );
  return [
    ...breaks.map((match) => match.index + match[0].length),
    source.length,
  ];
}

/**
 * The saved numbering of a script. Published clients validate cloud records against
 * exactly these pieces, so do not change it. Show learners `scriptSentences` instead.
 */
export function splitScript(text: string): string[] {
  return scriptSentences(text).flatMap((sentence) => sentence.parts);
}

const CALENDAR =
  /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b|^(?:January|February|March|April|May|June|July|August|September|October|November|December)\b|^(?:EST|EDT|CST|PST|PDT|GMT|UTC)\b/;

/** Words that begin a sentence far more often than they follow "U.S." in a name. */
const STARTS =
  /^(?:I|You|He|She|It|We|They|This|That|These|Those|There|Here|The|A|An|My|Your|His|Her|Its|Our|Their|And|But|So|Or|If|When|While|Then|Now|After|Before|Because|Since|As|At|In|On|For|From|With|What|Who|Why|How|Where|Is|Are|Was|Were|Do|Does|Did|Can|Could|Will|Would|Should|May|Please|Yes|No|Not|Next|First|Finally|However|Today|Tomorrow|Yesterday|Many|Some|Most|All|One|Both|Each)\b/;
/** A full stop that belongs to "9:30 a.m." or "No. 3" rather than ending the sentence. */
function continues(before: string, after: string): boolean {
  const next = after.trimStart();
  if (!next || after.slice(0, after.length - next.length).includes("\n"))
    return false;
  const small = /^[a-z(]/.test(next);
  const number = /^\d/.test(next);
  // "the U.S. Army": letters with full stops go on, unless the next word begins a sentence.
  if (/\b(?:[A-Z]\.){2,}$/.test(before) && /^[A-Z][a-z]/.test(next))
    return !STARTS.test(next);
  if (/\b[ap]\.m\.$/i.test(before))
    return small || number || CALENDAR.test(next);
  if (/\b(?:No|Nos|Fig|Vol|Ch|pp?|approx|ext)\.$/i.test(before)) return number;
  if (/\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.$/.test(before))
    return number || small;
  return (
    small &&
    /\b(?:etc|Inc|Ltd|Co|Corp|dept|approx|est|Ph\.D|M\.D|B\.A|M\.A|M\.B\.A)\.$/i.test(
      before,
    )
  );
}

export interface ScriptSentence {
  text: string;
  /** Stored piece numbers. Usually one, more when an old rule cut the sentence. */
  pieces: number[];
  parts: string[];
}

/**
 * The sentences a learner practises, each with the stored pieces it covers. `joined` holds the
 * pieces after which the learner put two sentences together.
 */
export function scriptSentences(
  text: string,
  joined: readonly string[] = [],
): ScriptSentence[] {
  const source = text.replace(/\r\n?/g, "\n");
  const sentences: (ScriptSentence & { start: number })[] = [];
  let piece = 0;
  let start = 0;
  let open = false;
  for (const end of scriptBreaks(source)) {
    const part = source.slice(start, end).trim();
    if (part) {
      const current = sentences.at(-1);
      if (open && current) {
        current.pieces.push(piece);
        current.parts.push(part);
        current.text = source.slice(current.start, end).trim();
      } else
        sentences.push({ start, text: part, pieces: [piece], parts: [part] });
      piece += 1;
      open =
        continues(source.slice(0, end), source.slice(end)) ||
        joined.includes(part);
    }
    start = end;
  }
  return sentences.map(({ text: sentence, pieces, parts }) => ({
    text: sentence,
    pieces,
    parts,
  }));
}

export const hasPiece = (marks: readonly number[], sentence: ScriptSentence) =>
  sentence.pieces.some((piece) => marks.includes(piece));

/**
 * Checked as a whole: where the learner put sentences together, each of them has to be. `all` are
 * the sentences as they were before.
 */
export const wholeChecked = (
  marks: readonly number[],
  sentence: ScriptSentence,
  all: readonly ScriptSentence[],
) =>
  all
    .filter(({ pieces }) => pieces.some((at) => sentence.pieces.includes(at)))
    .every((item) => hasPiece(marks, item));

/** Marks or clears a whole sentence in the stored numbering. */
export function togglePieces(
  marks: readonly number[],
  sentence: ScriptSentence,
  on = !hasPiece(marks, sentence),
): number[] {
  const rest = marks.filter((piece) => !sentence.pieces.includes(piece));
  return (on ? [...rest, ...sentence.pieces] : rest).sort((a, b) => a - b);
}
function indices(value: unknown, size: number): number[] {
  if (!Array.isArray(value) || value.length > MAX_SCRIPT_SENTENCES) invalid();
  return [...new Set(value.map((item) => integer(item, 0, size - 1)))].sort(
    (a, b) => a - b,
  );
}
function attempt(
  value: unknown,
  sentences: string[],
  text: string,
): ScriptAttempt {
  const row = object(value);
  if (typeof row.id !== "string" || !SCRIPT_UUID.test(row.id)) invalid();
  if (row.scope !== "sentence" && row.scope !== "full") invalid();
  const index =
    row.scope === "sentence"
      ? integer(row.index, 0, sentences.length - 1)
      : null;
  if (row.scope === "full" && row.index !== null) invalid();
  if (!["recognition", "edited", "typed", "self"].includes(String(row.source)))
    invalid();
  if (typeof row.completed !== "boolean") invalid();
  const expectedWords = countWords(index === null ? text : sentences[index]);
  if (row.expectedWords !== expectedWords) invalid();
  const counts = Object.fromEntries(
    ["matchedWords", "missingWords", "extraWords", "changedWords"].map(
      (key) => [key, integer(row[key], 0, MAX_SCRIPT_WORDS)],
    ),
  ) as Pick<
    ScriptAttempt,
    "matchedWords" | "missingWords" | "extraWords" | "changedWords"
  >;
  if (
    row.source === "self"
      ? Object.values(counts).some(Boolean)
      : counts.matchedWords + counts.missingWords + counts.changedWords !==
        expectedWords
  )
    invalid();
  if (
    counts.matchedWords + counts.extraWords + counts.changedWords >
    MAX_SCRIPT_WORDS
  )
    invalid();
  return {
    id: row.id,
    at: stamp(row.at),
    scope: row.scope,
    index,
    source: row.source as ScriptAttempt["source"],
    expectedWords,
    ...counts,
    completed: row.completed,
  };
}
export function normalizeScriptInput(value: unknown): ScriptInput {
  const row = object(value);
  const title = boundedString(row.title, 100);
  const text = boundedString(row.text, MAX_SCRIPT_CHARACTERS);
  const words = countWords(text);
  const sentences = splitScript(text);
  if (
    !/[a-z]/i.test(text) ||
    !words ||
    words > MAX_SCRIPT_WORDS ||
    sentences.length > MAX_SCRIPT_SENTENCES
  )
    invalid();
  const study = object(row.study);
  if (
    !Array.isArray(study.attempts) ||
    study.attempts.length > MAX_SCRIPT_ATTEMPTS
  )
    invalid();
  const attempts = study.attempts.map((value) =>
    attempt(value, sentences, text),
  );
  if (new Set(attempts.map((item) => item.id)).size !== attempts.length)
    invalid();
  return {
    title,
    text,
    study: {
      sentenceChecks: indices(study.sentenceChecks, sentences.length),
      focusSentences: indices(study.focusSentences, sentences.length),
      attempts,
    },
  };
}
export function parseScriptDocument(value: unknown): ScriptDocument {
  const row = object(value);
  if (typeof row.id !== "string" || !SCRIPT_UUID.test(row.id)) invalid();
  const createdAt = stamp(row.createdAt),
    updatedAt = stamp(row.updatedAt);
  if (updatedAt < createdAt) invalid();
  return {
    ...normalizeScriptInput(row),
    id: row.id,
    revision: integer(row.revision, 1, Number.MAX_SAFE_INTEGER),
    createdAt,
    updatedAt,
  };
}

/**
 * The marks after the text was changed: a sentence that is still there word for word keeps what
 * was noted about it, wherever it now stands. Results of the whole text belong to the old one.
 */
export function carryStudy(
  before: Pick<ScriptInput, "text" | "study">,
  text: string,
): ScriptStudy {
  const source = (value: string) => value.replace(/\r\n?/g, "\n").trim();
  if (source(before.text) === source(text)) return before.study;
  const old = splitScript(source(before.text));
  const taken = new Set<number>();
  const from = splitScript(source(text)).map((sentence) => {
    const at = old.findIndex((item, i) => item === sentence && !taken.has(i));
    if (at >= 0) taken.add(at);
    return at;
  });
  const moved = (marks: readonly number[]) =>
    from.flatMap((at, i) => (at >= 0 && marks.includes(at) ? [i] : []));
  return {
    sentenceChecks: moved(before.study.sentenceChecks),
    focusSentences: moved(before.study.focusSentences),
    attempts: before.study.attempts.flatMap((attempt) => {
      const index = attempt.index === null ? -1 : from.indexOf(attempt.index);
      return index >= 0 ? [{ ...attempt, index }] : [];
    }),
  };
}
