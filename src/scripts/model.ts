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
/** Deterministic across browser and server; preserves the original sentence text. */
export function splitScript(text: string): string[] {
  const source = text.replace(/\r\n?/g, "\n");
  const breaks = Array.from(source.matchAll(/[.!?]+["'”’\])]*|\n+/g)).filter(
    (match) => {
      if (match[0].startsWith("\n")) return true;
      const end = match.index + match[0].length;
      if (end < source.length && !/\s/.test(source[end])) return false;
      return !(match[0] === "." && isAbbreviation(source, match.index));
    },
  );
  const endpoints = [
    ...breaks.map((match) => match.index + match[0].length),
    source.length,
  ];
  return endpoints
    .map((end, index) =>
      source.slice(index ? endpoints[index - 1] : 0, end).trim(),
    )
    .filter(Boolean);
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
