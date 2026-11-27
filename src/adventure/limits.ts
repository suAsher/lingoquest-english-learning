import type { AdventureDay, AdventureState, GuideStep } from "./types";

export const MAX_ATTEMPTS = 2000,
  MAX_DAYS = 20000,
  MAX_REPORTS = 50;
export const GUIDE_STEPS: GuideStep[] = [
  "summon",
  "merge",
  "wave",
  "command",
  "camp",
];
export function replaceDay(
  state: AdventureState,
  day: string,
  value: AdventureDay,
): AdventureState {
  if (!state.daily[day] && Object.keys(state.daily).length >= MAX_DAYS)
    throw new Error("本机日常记录已达到容量，请先导出备份。");
  return { ...state, daily: { ...state.daily, [day]: value } };
}
export function addGuideSteps(
  state: AdventureState,
  steps: GuideStep[],
): AdventureState {
  const fresh = steps.filter((step) => !state.guideSteps.includes(step));
  return fresh.length
    ? { ...state, guideSteps: [...state.guideSteps, ...new Set(fresh)] }
    : state;
}
