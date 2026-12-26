/** A first result that practice never replaces, next to the latest one. */
export interface Attempts<T extends { at: string }> {
  first?: T;
  last?: T;
  tries?: number;
}
const MAX_TRIES = 9_999;

/** Adds one attempt. Returns the same object when it was already recorded. */
export function addAttempt<T extends { at: string }, E extends Attempts<T>>(
  entry: E,
  attempt: T,
): E {
  const { first, last, tries = 0 } = entry;
  // A resent or doubly tapped submission carries the same time.
  if (attempt.at === first?.at || attempt.at === last?.at) return entry;
  const next = { ...entry, tries: Math.min(tries + 1, MAX_TRIES) };
  if (!first) return { ...next, first: attempt };
  // Another device answered earlier and has only now come online.
  if (attempt.at < first.at)
    return { ...next, first: attempt, last: last ?? first };
  return { ...next, last: last && attempt.at < last.at ? last : attempt };
}

export const validTries = (value: unknown): value is number | undefined =>
  value === undefined ||
  (typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_TRIES);
export const validTime = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 40 &&
  !Number.isNaN(Date.parse(value));
