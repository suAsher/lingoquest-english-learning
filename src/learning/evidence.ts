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
  /** So soon after a try that had shown the answer that it was seen again, not remembered. */
  soon?: true;
  /** With `soon`: it was another date, only too few hours later. Nothing was looked up. */
  near?: true;
  /** The gaps were right, but the rest of the sentence written around them was not. */
  loose?: true;
  /**
   * Changed instead of judged. "told": the app had named something that was off. "edit": the
   * learner went back to it. Neither is a verdict of the learner's own.
   */
  changed?: Changed;
}
export type Changed = "told" | "edit";

export interface Evidence {
  /** Never replaced by practice, only by a try that was in fact earlier. */
  first?: Try;
  last?: Try;
  /** The first time it was put right after a miss. Later slips never take it away. */
  fixed?: Try;
  /** The first time it was right on a later day without any help. */
  kept?: Try;
  tries?: number;
  /** Help seen since the last answer, so that leaving and returning does not clear it. */
  aids?: Aid[];
  /** When that help was last on the screen. What was seen yesterday is no help today. */
  seenAt?: string;
  /**
   * When the right answer was last on the screen beside an answer already checked. Done again
   * soon after that it can be put right, but it is not remembered.
   */
  shownAt?: string;
}

export interface EvidenceState {
  /** By episode or passage, then by question: "b0", "d1", "p5", "p5.1", "s2", "q0". */
  items: Record<string, Record<string, Evidence>>;
}

export type EvidenceEvent = { id: string; slot: string } & (
  | { type: "aid"; aid: Aid }
  /** A checked question is looked at again, with its answer. */
  | { type: "shown" }
  | {
      type: "answer";
      ok: boolean | null;
      self?: boolean;
      aids?: Aid[];
      again?: boolean;
      loose?: boolean;
      changed?: Changed;
      /** Help noted earlier was for the page that is being left, not for this answer. */
      own?: boolean;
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
    ...(raw.soon === true ? { soon: true as const } : {}),
    ...(raw.near === true ? { near: true as const } : {}),
    ...(raw.loose === true ? { loose: true as const } : {}),
    ...(raw.changed === "told" || raw.changed === "edit"
      ? { changed: raw.changed }
      : {}),
  };
}
const isTime = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 40 &&
  !Number.isNaN(Date.parse(value));
function parseEvidence(value: unknown): Evidence {
  const raw = object(value);
  const aids = raw.aids === undefined ? [] : parseAids(raw.aids);
  const tries = raw.tries ?? 0;
  if (
    typeof tries !== "number" ||
    !Number.isSafeInteger(tries) ||
    tries < 0 ||
    tries > MAX_TRIES ||
    ((raw.last ?? raw.fixed ?? raw.kept) !== undefined &&
      raw.first === undefined)
  )
    fail();
  return {
    ...(raw.first === undefined ? {} : { first: parseTry(raw.first) }),
    ...(raw.last === undefined ? {} : { last: parseTry(raw.last) }),
    ...(raw.fixed === undefined ? {} : { fixed: parseTry(raw.fixed) }),
    ...(raw.kept === undefined ? {} : { kept: parseTry(raw.kept) }),
    ...(tries ? { tries } : {}),
    ...(aids.length ? { aids } : {}),
    ...(aids.length && isTime(raw.seenAt) ? { seenAt: raw.seenAt } : {}),
    ...(isTime(raw.shownAt) ? { shownAt: raw.shownAt } : {}),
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

const dayOf = ({ at }: Pick<Try, "at">) => localDate(new Date(at));
/** A quarter of an hour over midnight is another date, not another day. */
const REST = 6 * 3_600_000;
type At = Pick<Try, "at">;
const rested = (before: At, after: At) =>
  dayOf(after) > dayOf(before) &&
  Date.parse(after.at) - Date.parse(before.at) >= REST;
/**
 * The help still in mind. Before a first answer it stays: that answer is not one without help.
 * Later it wears off overnight, as an answer seen in an earlier try does. Records from before
 * `seenAt` only tell that it was seen after the latest try.
 */
export function freshAids(
  entry: Evidence | undefined,
  now = new Date().toISOString(),
): Aid[] {
  const since = entry?.seenAt ?? (entry?.last ?? entry?.first)?.at;
  return entry?.first && since && rested({ at: since }, { at: now })
    ? []
    : (entry?.aids ?? []);
}
/** Judged right after the answer had been missed: neither guessed early nor looked up. */
const putRight = (attempt: Try | undefined) =>
  attempt?.ok === true &&
  !attempt.aids?.some((aid) => aid === "early" || aid === "answer");
/** Right with nothing on the screen and nothing just seen. */
const unaided = (attempt: Try | undefined) =>
  attempt?.ok === true && !attempt.aids?.length && !attempt.soon;
const missed = (first: Try | undefined) =>
  (first?.ok === false || (first?.ok === null && first.self === false)) &&
  !first.aids?.includes("answer");

/** What was reached once, taken from the latest try before another one replaces it. */
function reached({ first, last, fixed, kept }: Evidence) {
  const right = fixed ?? (missed(first) && putRight(last) ? last : undefined);
  const later =
    kept ?? (first && unaided(last) && rested(first, last!) ? last : undefined);
  return {
    ...(right ? { fixed: right } : {}),
    ...(later ? { kept: later } : {}),
  };
}

function answered(
  entry: Evidence,
  event: Extract<EvidenceEvent, { type: "answer" }>,
  at: string,
): Evidence {
  const { first, last, tries = 0 } = entry;
  // A resent or doubly tapped submission carries the same time.
  if (at === first?.at || at === last?.at) return entry;
  const aids = event.own
    ? (event.aids ?? [])
    : union(freshAids(entry, at), event.aids);
  const before = last ?? first;
  const shown =
    entry.shownAt !== undefined &&
    at >= entry.shownAt &&
    !rested({ at: entry.shownAt }, { at });
  const soon =
    shown ||
    (before && at > before.at && !unaided(before) && !rested(before, { at }));
  const attempt: Try = {
    at,
    ok: event.ok,
    ...(event.self === undefined ? {} : { self: event.self }),
    ...(aids.length ? { aids } : {}),
    // Every checked answer is followed by the right one. Knowing it already is no new help.
    ...(soon ? { soon: true as const } : {}),
    ...(soon && !shown && before && dayOf(before) !== dayOf({ at })
      ? { near: true as const }
      : {}),
    ...(event.loose ? { loose: true as const } : {}),
    ...(event.changed ? { changed: event.changed } : {}),
  };
  const count = { tries: Math.min(tries + 1, MAX_TRIES) };
  if (!first)
    return {
      first: event.again ? { ...attempt, again: true } : attempt,
      ...count,
    };
  // Another device answered earlier and has only now come online.
  if (at < first.at)
    return {
      ...reached({ ...entry, first: attempt, last: last ?? first }),
      first: attempt,
      last: last ?? first,
      ...count,
    };
  return {
    first,
    last: last && at < last.at ? last : attempt,
    // Only now that another try replaces it does the one before need a place of its own.
    ...reached(entry),
    ...count,
  };
}

/** Seen again within the hour, nothing new has to be kept. */
const HOUR = 3_600_000;
const isRecent = (at: string | undefined, now: string) =>
  at !== undefined && Math.abs(Date.parse(now) - Date.parse(at)) < HOUR;
/** Whether the answers were seen too lately for a right one to prove anything. */
export const justShown = (
  state: EvidenceState | undefined,
  id: string,
  slots: string[],
  now = new Date().toISOString(),
): boolean =>
  slots.some((slot) => {
    const at = state?.items[id]?.[slot]?.shownAt;
    return at !== undefined && !rested({ at }, { at: now });
  });
/** What to note when checked questions are on the screen with their answers. */
export const answersShown = (
  state: EvidenceState | undefined,
  id: string,
  slots: string[],
  now = new Date().toISOString(),
): EvidenceEvent[] =>
  slots
    .filter((slot) => !isRecent(state?.items[id]?.[slot]?.shownAt, now))
    .map((slot) => ({ type: "shown", id, slot }));
function noted(entry: Evidence, aid: Aid, now: string): Evidence {
  const aids = freshAids(entry, now);
  return aids.includes(aid) && (!entry.first || isRecent(entry.seenAt, now))
    ? entry
    : { ...entry, aids: union(aids, [aid]), seenAt: now };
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
      : event.type === "shown"
        ? isRecent(entry.shownAt, now)
          ? entry
          : { ...entry, shownAt: now }
        : noted(entry, event.aid, now);
  if (next === entry) return base;
  return {
    items: { ...base.items, [event.id]: { ...slots, [event.slot]: next } },
  };
}

/**
 * Help to note before the first answer. Later practice may use any help freely, unless the
 * question is being answered once more right now: `again`.
 */
export const newAids = (
  state: EvidenceState | undefined,
  id: string,
  slots: string[],
  aid: Aid,
  again = false,
): EvidenceEvent[] =>
  slots
    .filter((slot) => {
      const entry = state?.items[id]?.[slot];
      return (again || !entry?.first) && !freshAids(entry).includes(aid);
    })
    .map((slot) => ({ type: "aid", id, slot, aid }));

/**
 * Not there at first, by the app's check or the learner's own, and right later. Looking the
 * answer up first is not a mistake to correct, and a choice made before listening corrects
 * nothing. Missing it again later does not undo it. The only definition: every page counts by it.
 */
export const isCorrected = (entry: Evidence) => Boolean(correction(entry));
/** The try that put it right, the first of them. */
export const correction = (entry: Evidence): Try | undefined =>
  missed(entry.first) ? reached(entry).fixed : undefined;

/**
 * The first time it was right on a later day than the first try, without any help and without
 * having just seen the answer: the only proof of remembering.
 */
export const remembered = (entry: Evidence): Try | undefined =>
  reached(entry).kept;
export const isRemembered = (entry: Evidence) => Boolean(remembered(entry));

/**
 * Where a question stands, best result first. Every page takes its words from here, so that the
 * same answer is never called two things.
 */
export const STANDINGS = {
  own: "第一次独立答对",
  aided: "第一次借助提示答对",
  self: "第一次自己判断会了",
  kept: "隔天独立答对",
  redone: "重做答对",
  hinted: "按提示改对",
  copied: "看过答案后答对",
  near: "隔了不到 6 小时答对",
  judged: "后来自己判断会了",
  open: "还要练",
} as const;
export type Standing = keyof typeof STANDINGS;
export function standingOf(entry: Evidence): Standing {
  const { first, last } = entry;
  const looked = first?.aids?.includes("answer");
  if (first?.ok && !looked) return first.aids?.length ? "aided" : "own";
  if (first?.ok === null && first.self && !looked)
    return isRemembered(entry) ? "kept" : "self";
  if (isRemembered(entry)) return "kept";
  // Looked up on an earlier visit, the very first answer can already be right.
  const right =
    correction(entry) ??
    (last?.ok ? last : !last && first?.ok ? first : undefined);
  if (right) {
    // After midnight, but too early to prove anything. Nothing was looked up for it either.
    const near = [right, last].some(
      (attempt) => attempt?.ok && attempt.near && !attempt.aids?.length,
    );
    return right.aids?.includes("hint")
      ? "hinted"
      : !right.soon && !right.aids?.includes("answer") && !looked
        ? "redone"
        : near
          ? "near"
          : "copied";
  }
  return last?.ok === null && last.self ? "judged" : "open";
}
/** What an answer without a checked result says about itself. */
export const undecided = ({ self, changed }: Try): string =>
  self
    ? "自己判断会了"
    : changed === "told"
      ? "系统提示要改"
      : changed === "edit"
        ? "写完又回去改"
        : "自己判断还要练";
const passes = ({ ok, self }: Try) =>
  ok === true || (ok === null && Boolean(self));
/**
 * Whether a question has to be asked again tomorrow: missed at the latest try, or so far only
 * right with the answer or a hint just seen. The one rule for every exercise and for every way
 * through it, so that leaving and coming back plans the same as changing the sentence in place.
 */
export const comesBack = (entry: Evidence | undefined): boolean => {
  const latest = entry?.last ?? entry?.first;
  if (!entry || !latest) return false;
  const standing = standingOf(entry);
  return (
    !passes(latest) ||
    standing === "copied" ||
    standing === "near" ||
    standing === "hinted" ||
    // Told on an earlier visit what was off, the very first answer on record can be right.
    (standing === "aided" && Boolean(latest.aids?.includes("hint"))) ||
    // The gaps were right, the sentence around them was not, and has not been managed alone.
    Boolean(latest.loose) ||
    Boolean(entry.first?.loose && latest.aids?.length)
  );
};
/** Managed before, missed at the latest try. */
export const hasSlipped = (entry: Evidence) =>
  Boolean(entry.last && !passes(entry.last)) && standingOf(entry) !== "open";

export interface DrillResult {
  total: number;
  /** Right at the very first try, whatever was practised since. */
  first: number;
  /** Judged right by the learner alone at the first try. */
  self: number;
  /** Right at the latest try. */
  now: number;
  /** Right before, missed at the latest try. */
  slipped: number;
  /** Gaps right, the sentence around them not. */
  loose: number;
  /** How many questions stand where. Together they are all of them. */
  counts: Record<Standing, number>;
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
  const counts = Object.fromEntries(
    Object.keys(STANDINGS).map((name) => [name, 0]),
  ) as Record<Standing, number>;
  for (const entry of entries) counts[standingOf(entry)] += 1;
  return {
    total,
    first: counts.own + counts.aided,
    self: entries.filter(({ first }) => first!.ok === null && first!.self)
      .length,
    now: latest.filter(([most]) => passes(most)).length,
    slipped: latest.filter(
      ([most], i) => !passes(most) && standingOf(entries[i]) !== "open",
    ).length,
    loose: latest.filter(([most]) => most.loose).length,
    counts,
  };
}
/** The result in words whose numbers add up to all the questions. */
export function drillText({
  total,
  first,
  slipped,
  loose,
  counts,
}: DrillResult): string {
  const later = (Object.keys(STANDINGS) as Standing[]).filter(
    (name) => !["own", "aided"].includes(name) && counts[name],
  );
  const own = `第一次答对 ${first}/${total}`;
  const parts = [
    own,
    ...later.map((name) => `${STANDINGS[name]} ${counts[name]} 题`),
  ].join("，");
  const notes = [
    slipped && `其中 ${slipped} 题最近又没答对，要巩固`,
    loose && `有 ${loose} 句空格填对了，整句和原文有差异`,
  ].filter(Boolean);
  return [parts, ...notes].join("。");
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
