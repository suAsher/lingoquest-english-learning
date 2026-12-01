import type { MinutesChoice } from "./types";

const KEY = "lingoquest.vocab.minutes";

/** A per-device convenience; the page works the same when storage is unavailable. */
export function readMinutes(): MinutesChoice {
  try {
    const value = Number(window.localStorage.getItem(KEY));
    return value === 5 || value === 20 ? value : 10;
  } catch {
    return 10;
  }
}

export function writeMinutes(value: MinutesChoice): void {
  try {
    window.localStorage.setItem(KEY, String(value));
  } catch {
    /* Private windows may refuse storage; the choice then lasts for this visit. */
  }
}
