/**
 * What a learner managed on the first try, kept apart from later corrections and from their own
 * judgement. Only results, times and the help used are stored, never the learner's words.
 */
import { localDate } from "./activity-dates";
import { isEpisodeId } from "../listen/catalog";
import { findPassage } from "../reader/content";

/**
 * Help that was on screen before an answer. "hint" is the app having said what was wrong with the
 * sentence just handed in.
 */
export const AIDS = ["early", "text", "translation", "answer", "hint"] as const;
export type Aid = (typeof AIDS)[number];

export interface Try {
  at: string;
  /** `null` when the text cannot be judged reliably. */
  ok: boolean | null;
  /** The learner's own verdict. It never counts as a right answer. */
  self?: boolean;
  aids?: Aid[];
  /** Answered before single questions were recorded, so the real first try is not known. */
  again?: true;
}

export interface Evidence {
  /** Never replaced by practice, only by a try that was in fact earlier. */
  first?: Try;
  last?: Try;
  tries?: number;
  /** Help seen since the last answer, so that leaving and returning does not clear it. */
  aids?: Aid[];
}

export interface EvidenceState {
  /** By episode or passage, then by question: "b0", "d1", "p5", "p5.1", "s2", "q0". */
  items: Record<string, Record<string, Evidence>>;
}

export type EvidenceEvent = { id: string; slot: string } & (
  | { type: "aid"; aid: Aid }
  | {
      type: "answer";
      ok: boolean | null;
      self?: boolean;
      aids?: Aid[];
      again?: boolean;
    }
);

const KINDS = {
  blind: "b",
  dictation: "d",
  pattern: "p",
  speak: "s",
  reader: "q",
} as const;
export const evidenceSlot = (
  kind: keyof typeof KINDS,
  index: number,
  variant = 0,
) => `${KINDS[kind]}${index}${variant ? `.${variant}` : ""}`;

const SLOT = /^[bdpsq]\d{1,2}(?:\.\d)?$/;
const MAX_TRIES = 9_999;
const known = (id: string) => isEpisodeId(id) || Boolean(findPassage(id));

function fail(): never {
  throw new Error("作答记录格式无效，请保留备份后重试。");
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}
function parseAids(value: unknown): Aid[] {
  if (!Array.isArray(value) || value.length > AIDS.length) fail();
  // Kinds added by a later version are ignored rather than losing the whole record.
  return AIDS.filter((aid) => value.includes(aid));
}
function parseTry(value: unknown): Try {
  const raw = object(value);
  if (
    typeof raw.at !== "string" ||
    raw.at.length > 40 ||
    Number.isNaN(Date.parse(raw.at)) ||
    (raw.ok !== null && typeof raw.ok !== "boolean") ||
    (raw.self !== undefined && typeof raw.self !== "boolean")
  )
    fail();
  const aids = raw.aids === undefined ? [] : parseAids(raw.aids);
  return {
    at: raw.at,
    ok: raw.ok,
    ...(raw.self === undefined ? {} : { self: raw.self }),
    ...(aids.length ? { aids } : {}),
    ...(raw.again === true ? { again: true as const } : {}),
  };
}
function parseEvidence(value: unknown): Evidence {
  const raw = object(value);
  const aids = raw.aids === undefined ? [] : parseAids(raw.aids);
  const tries = raw.tries ?? 0;
  if (
    typeof tries !== "number" ||
    !Number.isSafeInteger(tries) ||
    tries < 0 ||
    tries > MAX_TRIES ||
    (raw.last !== undefined && raw.first === undefined)
  )
    fail();
  return {
    ...(raw.first === undefined ? {} : { first: parseTry(raw.first) }),
    ...(raw.last === undefined ? {} : { last: parseTry(raw.last) }),
    ...(tries ? { tries } : {}),
    ...(aids.length ? { aids } : {}),
  };
}

export function parseEvidenceState(value: unknown): EvidenceState {
  const items = Object.entries(object(object(value).items));
  if (items.length > 3_000) fail();
  return {
    items: Object.fromEntries(
      items
        // Retired episodes and texts are dropped instead of failing the backup.
        .filter(([id]) => known(id))
        .map(([id, slots]) => {
          const entries = Object.entries(object(slots));
          if (entries.length > 60) fail();
          return [
            id,
            Object.fromEntries(
              entries.map(([slot, entry]) => {
                if (!SLOT.test(slot)) fail();
                return [slot, parseEvidence(entry)];
              }),
            ),
          ];
        }),
    ),
  };
}

const union = (a: readonly Aid[] = [], b: readonly Aid[] = []) =>
  AIDS.filter((aid) => a.includes(aid) || b.includes(aid));

function answered(
  entry: Evidence,
  event: Extract<EvidenceEvent, { type: "answer" }>,
  at: string,
): Evidence {
  const { first, last, tries = 0 } = entry;
  // A resent or doubly tapped submission carries the same time.
  if (at === first?.at || at === last?.at) return entry;
  const aids = union(entry.aids, event.aids);
  const attempt: Try = {
    at,
    ok: event.ok,
    ...(event.self === undefined ? {} : { self: event.self }),
    ...(aids.length ? { aids } : {}),
  };
  const count = { tries: Math.min(tries + 1, MAX_TRIES) };
  if (!first)
    return {
      first: event.again ? { ...attempt, again: true } : attempt,
      ...count,
    };
  // Another device answered earlier and has only now come online.
  if (at < first.at) return { first: attempt, last: last ?? first, ...count };
  return { first, last: last && at < last.at ? last : attempt, ...count };
}

export function applyEvidence(
  state: EvidenceState | undefined,
  event: EvidenceEvent,
  now = new Date().toISOString(),
): EvidenceState {
  const base = state ?? { items: {} };
  if (!known(event.id) || !SLOT.test(event.slot)) return base;
  const slots = base.items[event.id] ?? {};
  const entry = slots[event.slot] ?? {};
  const next =
    event.type === "answer"
      ? answered(entry, event, now)
      : entry.aids?.includes(event.aid)
        ? entry
        : { ...entry, aids: union(entry.aids, [event.aid]) };
  if (next === entry) return base;
  return {
    items: { ...base.items, [event.id]: { ...slots, [event.slot]: next } },
  };
}

/** Help to note before the first answer. Later practice may use any help freely. */
export const newAids = (
  state: EvidenceState | undefined,
  id: string,
  slots: string[],
  aid: Aid,
): EvidenceEvent[] =>
  slots
    .filter((slot) => {
      const entry = state?.items[id]?.[slot];
      return !entry?.first && !entry?.aids?.includes(aid);
    })
    .map((slot) => ({ type: "aid", id, slot, aid }));

/**
 * Not there at first, by the app's check or the learner's own, and right later. Looking the
 * answer up first is not a mistake to correct, and a choice made before listening corrects
 * nothing. The only definition: every page counts by it.
 */
export const isCorrected = ({ first, last }: Evidence) =>
  (first?.ok === false || (first?.ok === null && first.self === false)) &&
  !first.aids?.includes("answer") &&
  last?.ok === true &&
  !last.aids?.some((aid) => aid === "early" || aid === "answer");

/** Right on a later day than the first try, without any help: the only proof of remembering. */
export const isRemembered = ({ first, last }: Evidence) =>
  Boolean(first && last?.ok && !last.aids?.length) &&
  localDate(new Date(last!.at)) > localDate(new Date(first!.at));

export interface DrillResult {
  total: number;
  /** Right at the very first try, whatever was practised since. */
  first: number;
  /** First missed, right by now. */
  corrected: number;
  /** Judged right by the learner alone at the first try. */
  self: number;
  /** Looked up first, right by now. */
  looked: number;
  /** Right at the latest try. */
  now: number;
}
/** What the single questions of a drill say. Null while some of them have no first try on record. */
export function drillResult(
  state: EvidenceState | undefined,
  id: string,
  kind: "dictation" | "pattern",
  total: number,
): DrillResult | null {
  const slots = state?.items[id] ?? {};
  // A situation has two versions of one question: the one tried first counts.
  const tried = Array.from({ length: total }, (_, index) =>
    [0, 1]
      .flatMap((variant) => slots[evidenceSlot(kind, index, variant)] ?? [])
      .filter(({ first }) => first)
      .sort((a, b) => a.first!.at.localeCompare(b.first!.at)),
  );
  const entries = tried.flatMap(([entry]) => entry ?? []);
  const latest = tried.map((versions) =>
    versions
      .map(({ first, last }) => last ?? first!)
      .sort((a, b) => b.at.localeCompare(a.at)),
  );
  if (!total || entries.length < total || entries.some((e) => e.first!.again))
    return null;
  const right = ({ ok, self }: Try) => ok === true || (ok === null && self);
  return {
    total,
    first: entries.filter(({ first }) => first!.ok).length,
    corrected: entries.filter(isCorrected).length,
    self: entries.filter(({ first }) => first!.ok === null && first!.self)
      .length,
    looked: entries.filter(
      ({ first, last }) => first!.aids?.includes("answer") && last?.ok,
    ).length,
    now: latest.filter(([most]) => right(most)).length,
  };
}
/** The result in words whose numbers add up to all the questions. */
export function drillText({
  total,
  first,
  corrected,
  self,
  looked,
  now,
}: DrillResult): string {
  const parts = [
    `第一次答对 ${first}/${total}`,
    self && `自己判断会了 ${self} 题`,
    corrected && `后来订正 ${corrected} 题`,
    looked && `看参考后再做对 ${looked} 题`,
    now < total && `还要练 ${total - now} 题`,
  ];
  return parts.filter(Boolean).join("，");
}

/** Right on the first try, judged by the app, without any help. */
export const firstTryAlone = (entry: Evidence | undefined) =>
  entry?.first?.ok === true && !entry.first.again && !entry.first.aids?.length;

/**
 * First answers in words that cannot be taken for a worse result than it was: two questions
 * chosen before listening and answered right are 2/2, only not independent yet.
 */
export function firstTryText(entries: (Evidence | undefined)[]): string {
  const firsts = entries.flatMap(({ first } = {}) => (first ? [first] : []));
  if (!firsts.length) return "";
  const has = (...kinds: Aid[]) =>
    firsts.filter(({ aids = [] }) => kinds.some((kind) => aids.includes(kind)))
      .length;
  const right = firsts.filter(({ ok }) => ok).length;
  const own = entries.filter(firstTryAlone).length;
  const free = firsts.filter(({ aids }) => !aids?.length).length;
  const early = has("early");
  const read = has("text", "translation", "answer");
  return [
    `答对 ${right}/${firsts.length}`,
    free ? `独立答对 ${own}` : "暂无独立作答",
    early && `没听到就先选了 ${early} 题`,
    read && `先看了原文或翻译 ${read} 题`,
  ]
    .filter(Boolean)
    .join("，");
}
