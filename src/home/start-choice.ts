import { findLevel, type StartLevel } from "../study/start";

/** Kept in this browser, like the number of new words a day. "skip" means: asked, not answered. */
const KEY = "lingoquest.start";

export function readStart(): { asked: boolean; level: StartLevel | null } {
  try {
    const value = window.localStorage.getItem(KEY);
    return { asked: Boolean(value), level: findLevel(value) };
  } catch {
    return { asked: false, level: null };
  }
}

export function writeStart(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* Private windows may refuse storage; the choice then lasts for this visit. */
  }
}
