import { findScenario, isScenarioId } from "./scenarios";
import type {
  CardRecall,
  ObjectiveStatus,
  PersonalCard,
  RoleplayDebrief,
  RoleplaySession,
  RoleplaySource,
  RoleplayTurn,
  SuggestionCategory,
} from "./types";

export const MAX_USER_TURNS = 12;
export const MAX_TURN_CHARS = 400;
export const MAX_PARTNER_CHARS = 600;
export const MAX_CARDS = 300;
export const MAX_SUGGESTIONS = 5;
export const MAX_EXPRESSIONS = 3;
export const CARD_INTERVALS = [1, 3, 7, 14, 30] as const;
export const ROLEPLAY_CONSENT_VERSION = "roleplay-text-v1";
export const ROLEPLAY_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const SOURCES: RoleplaySource[] = ["typed", "transcript", "edited"];
const CATEGORIES: SuggestionCategory[] = [
  "grammar",
  "word_choice",
  "naturalness",
  "politeness",
  "missing_info",
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const fail = (message = "对练内容无效。"): never => {
  throw new Error(message);
};
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** Plain text only; returns "" for anything unusable so callers can drop it. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string" || CONTROL.test(value)) return "";
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  return text.length <= max ? text : "";
}

export function normalizeTurnText(value: unknown): string {
  const text = cleanText(value, MAX_TURN_CHARS);
  if (!text) fail(`每次回复需要 1–${MAX_TURN_CHARS} 个字符的纯文本。`);
  return text;
}

export function normalizeSource(value: unknown): RoleplaySource {
  return SOURCES.includes(value as RoleplaySource)
    ? (value as RoleplaySource)
    : fail();
}

export const userTurnCount = (turns: RoleplayTurn[]) =>
  turns.filter((turn) => turn.role === "user").length;

/** Matching ignores case, spacing and quote style, never wording. */
export function comparable(value: string): string {
  return value
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?,;:]+$/, "");
}

function quotedFrom(value: unknown, userTexts: string[]): string | null {
  const text = cleanText(value, MAX_TURN_CHARS);
  const needle = comparable(text);
  if (needle.length < 3) return null;
  return userTexts.some((line) => comparable(line).includes(needle))
    ? text
    : null;
}

/**
 * Model feedback survives only where it quotes what the learner actually wrote.
 * A met objective without such evidence is reported as not met.
 */
export function sanitizeDebrief(
  raw: unknown,
  userTexts: string[],
  objectiveIds: string[],
): RoleplayDebrief {
  const value = record(raw);
  const rawObjectives = Array.isArray(value.objectives)
    ? value.objectives.map(record)
    : [];
  const objectives = objectiveIds.map((id) => {
    const found = rawObjectives.find((item) => item.id === id);
    const evidence = found ? quotedFrom(found.evidence, userTexts) : null;
    return { id, met: found?.met === true && evidence !== null, evidence };
  });
  const suggestions = (
    Array.isArray(value.suggestions) ? value.suggestions : []
  )
    .map(record)
    .flatMap((item) => {
      const original = quotedFrom(item.original, userTexts);
      const better = cleanText(item.better, MAX_TURN_CHARS);
      const whyZh = cleanText(item.whyZh, 300);
      const category = CATEGORIES.includes(item.category as SuggestionCategory)
        ? (item.category as SuggestionCategory)
        : null;
      if (
        !original ||
        !better ||
        !whyZh ||
        !category ||
        comparable(original) === comparable(better)
      )
        return [];
      return [{ original, better, whyZh, category }];
    })
    .slice(0, MAX_SUGGESTIONS);
  const expressions = (
    Array.isArray(value.expressions) ? value.expressions : []
  )
    .map(record)
    .flatMap((item) => {
      const en = cleanText(item.en, 120);
      const zh = cleanText(item.zh, 120);
      const example = cleanText(item.example, 300);
      return en && zh ? [{ en, zh, example }] : [];
    })
    .slice(0, MAX_EXPRESSIONS);
  return {
    objectives,
    suggestions,
    expressions,
    summaryZh: cleanText(value.summaryZh, 400),
  };
}

/** Objectives only move forward; the model cannot un-meet an objective. */
export function mergeObjectives(
  current: Record<string, ObjectiveStatus>,
  update: unknown,
  objectiveIds: string[],
): Record<string, ObjectiveStatus> {
  const raw = record(update);
  return Object.fromEntries(
    objectiveIds.map((id) => [
      id,
      current[id] === "likely_met" || raw[id] === true ? "likely_met" : "open",
    ]),
  ) as Record<string, ObjectiveStatus>;
}

export function initialObjectives(objectiveIds: string[]) {
  return mergeObjectives({}, {}, objectiveIds);
}

function parseTurn(value: unknown): RoleplayTurn {
  const row = record(value);
  const role =
    row.role === "user" || row.role === "partner" ? row.role : fail();
  const text = cleanText(
    row.text,
    role === "user" ? MAX_TURN_CHARS : MAX_PARTNER_CHARS,
  );
  if (!text || typeof row.id !== "string" || typeof row.at !== "string") fail();
  return {
    id: row.id as string,
    role,
    text,
    at: row.at as string,
    ...(role === "user" ? { source: normalizeSource(row.source) } : {}),
  };
}

function parseDebrief(value: unknown, objectiveIds: string[]) {
  if (value === null || value === undefined) return null;
  const row = record(value);
  const objectives = Array.isArray(row.objectives)
    ? row.objectives.map(record)
    : fail();
  return {
    objectives: objectiveIds.map((id) => {
      const item = objectives.find((entry) => entry.id === id);
      const evidence = cleanText(item?.evidence, MAX_TURN_CHARS) || null;
      return { id, met: item?.met === true && evidence !== null, evidence };
    }),
    suggestions: (Array.isArray(row.suggestions) ? row.suggestions : [])
      .map(record)
      .filter(
        (item) =>
          cleanText(item.original, MAX_TURN_CHARS) &&
          cleanText(item.better, MAX_TURN_CHARS) &&
          cleanText(item.whyZh, 300) &&
          CATEGORIES.includes(item.category as SuggestionCategory),
      )
      .slice(0, MAX_SUGGESTIONS) as RoleplayDebrief["suggestions"],
    expressions: (Array.isArray(row.expressions) ? row.expressions : [])
      .map(record)
      .filter((item) => cleanText(item.en, 120) && cleanText(item.zh, 120))
      .map((item) => ({
        en: item.en as string,
        zh: item.zh as string,
        example: cleanText(item.example, 300),
      }))
      .slice(0, MAX_EXPRESSIONS),
    summaryZh: cleanText(row.summaryZh, 400),
  };
}

/** Validates a session coming back from the API before the UI trusts it. */
export function parseRoleplaySession(value: unknown): RoleplaySession {
  const row = record(value);
  if (typeof row.id !== "string" || !isScenarioId(row.scenarioId)) fail();
  const scenario = findScenario(row.scenarioId as string)!;
  const ids = scenario.objectives.map((objective) => objective.id);
  const status =
    row.status === "active" || row.status === "finished" ? row.status : fail();
  if (!Array.isArray(row.turns) || row.turns.length > MAX_USER_TURNS * 2 + 1)
    fail();
  const turns = (row.turns as unknown[]).map(parseTurn);
  if (
    !Number.isSafeInteger(row.revision) ||
    (row.revision as number) < 1 ||
    typeof row.createdAt !== "string" ||
    typeof row.updatedAt !== "string"
  )
    fail();
  return {
    id: row.id as string,
    scenarioId: scenario.id,
    status,
    turns,
    objectives: mergeObjectives(
      {},
      Object.fromEntries(
        Object.entries(record(row.objectives)).map(([key, item]) => [
          key,
          item === "likely_met",
        ]),
      ),
      ids,
    ),
    debrief: parseDebrief(row.debrief, ids),
    revision: row.revision as number,
    createdAt: row.createdAt as string,
    updatedAt: row.updatedAt as string,
  };
}

export function addDays(day: string, days: number): string {
  if (!DAY.test(day)) fail();
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function parseCard(value: unknown): PersonalCard {
  const row = record(value);
  const origin = record(row.origin);
  const srs = record(row.srs);
  const en = cleanText(row.en, 120);
  const zh = cleanText(row.zh, 120);
  const example = cleanText(row.example, 300);
  if (
    typeof row.id !== "string" ||
    !ROLEPLAY_UUID.test(row.id) ||
    !en ||
    !zh ||
    (row.example !== "" && !example) ||
    !isScenarioId(origin.scenarioId) ||
    typeof origin.sessionId !== "string" ||
    !ROLEPLAY_UUID.test(origin.sessionId) ||
    !CARD_INTERVALS.includes(srs.interval as (typeof CARD_INTERVALS)[number]) ||
    typeof srs.dueDay !== "string" ||
    !DAY.test(srs.dueDay) ||
    !(
      srs.lastDay === null ||
      (typeof srs.lastDay === "string" && DAY.test(srs.lastDay))
    ) ||
    !Number.isSafeInteger(srs.reviews) ||
    (srs.reviews as number) < 0 ||
    typeof row.createdAt !== "string" ||
    Number.isNaN(Date.parse(row.createdAt))
  )
    fail("表达卡内容无效。");
  return {
    id: row.id as string,
    en,
    zh,
    example,
    origin: {
      scenarioId: origin.scenarioId as PersonalCard["origin"]["scenarioId"],
      sessionId: origin.sessionId as string,
    },
    srs: {
      interval: srs.interval as number,
      dueDay: srs.dueDay as string,
      lastDay: srs.lastDay as string | null,
      reviews: srs.reviews as number,
    },
    createdAt: row.createdAt as string,
  };
}

export function normalizeCards(value: unknown): PersonalCard[] {
  if (!Array.isArray(value) || value.length > MAX_CARDS)
    fail(`最多保存 ${MAX_CARDS} 张表达卡。`);
  const cards = (value as unknown[]).map(parseCard);
  if (new Set(cards.map((card) => card.id)).size !== cards.length)
    fail("表达卡内容无效。");
  return cards;
}

export function createCard(
  input: { en: string; zh: string; example: string },
  origin: PersonalCard["origin"],
  day: string,
  id: string,
  now = new Date(),
): PersonalCard {
  return parseCard({
    id,
    en: input.en,
    zh: input.zh,
    example: input.example,
    origin,
    srs: { interval: 1, dueDay: addDays(day, 1), lastDay: null, reviews: 0 },
    createdAt: now.toISOString(),
  });
}

/** Self-rated recall; "partial" keeps the interval, "forgot" restarts it. */
export function reviewCard(
  card: PersonalCard,
  recall: CardRecall,
  day: string,
): PersonalCard {
  const index = CARD_INTERVALS.indexOf(
    card.srs.interval as (typeof CARD_INTERVALS)[number],
  );
  const nextIndex =
    recall === "recalled"
      ? Math.min(index + 1, CARD_INTERVALS.length - 1)
      : recall === "partial"
        ? index
        : 0;
  const interval = CARD_INTERVALS[nextIndex];
  return {
    ...card,
    srs: {
      interval,
      dueDay: addDays(day, interval),
      lastDay: day,
      reviews: card.srs.reviews + 1,
    },
  };
}

export const dueCards = (cards: PersonalCard[], day: string) =>
  cards.filter((card) => card.srs.dueDay <= day);
