import { findRole, type Role } from "../study/roles";

/** Kept in this browser, like the number of new words a day. It is never uploaded. */
const KEY = "lingoquest.role";

export function readRole(): Role | null {
  try {
    return findRole(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function writeRole(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* Private windows may refuse storage; the choice then lasts for this visit. */
  }
}
