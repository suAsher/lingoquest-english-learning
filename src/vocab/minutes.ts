import { DAILY_WORDS } from "./engine";
import type { DailyWords } from "./types";

const KEY = "lingoquest.vocab.minutes";

/** New words a day, kept on this device; the page works the same without storage. */
export function readDaily(): DailyWords {
  try {
    const value = Number(window.localStorage.getItem(KEY)) as DailyWords;
    return DAILY_WORDS.includes(value) ? value : 10;
  } catch {
    return 10;
  }
}

export function writeDaily(value: DailyWords): void {
  try {
    window.localStorage.setItem(KEY, String(value));
  } catch {
    /* Private windows may refuse storage; the choice then lasts for this visit. */
  }
}
