import { getProfileStorageKey } from "../learning/storage";
import { parseKept, type KeptAnswers } from "./kept";

export const keptKey = (profile: string) => {
  getProfileStorageKey(profile);
  return `lingoquest.kept.v1:${profile}`;
};
export const readKept = (profile: string) =>
  parseKept(localStorage.getItem(keptKey(profile)));

/** Reads again before writing, so another tab's answers are not lost. */
export function changeKept(
  profile: string,
  change: (state: KeptAnswers) => KeptAnswers,
): KeptAnswers {
  const before = readKept(profile);
  const next = change(before);
  if (next === before) return before;
  try {
    localStorage.setItem(keptKey(profile), JSON.stringify(next));
  } catch {
    throw new Error("本机空间不足，没有保存。");
  }
  return next;
}
export const clearKept = (profile: string) =>
  localStorage.removeItem(keptKey(profile));
