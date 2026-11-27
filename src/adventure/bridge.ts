import type { DefenseState } from "../defense/types";
import { localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { addGuideSteps, MAX_REPORTS, replaceDay } from "./limits";
import type { BattleReport, GuideStep } from "./types";

/** Save the simulation every tick, but produce learning-route facts only at real transitions. */
export function recordDefenseTransition(
  progress: Progress,
  beforeDefense: DefenseState,
  afterDefense: DefenseState,
  date = new Date(),
): Progress {
  if (
    beforeDefense === afterDefense ||
    afterDefense.sequence < progress.defense.sequence
  )
    return progress;
  const before = beforeDefense.run,
    after = afterDefense.run;
  let adventure = progress.adventure;
  if (before && after && before.id === after.id) {
    const steps: GuideStep[] = [];
    if (after.stats.summons >= 2 && after.stats.summons > before.stats.summons)
      steps.push("summon");
    if (after.stats.merges > before.stats.merges) steps.push("merge");
    if (before.phase === "prepare" && after.phase === "battle")
      steps.push("wave");
    if (
      Object.keys(after.commands).some(
        (id) =>
          after.commands[id as keyof typeof after.commands] >
          before.commands[id as keyof typeof before.commands],
      )
    )
      steps.push("command");
    adventure = addGuideSteps(adventure, steps);
    if (
      before.phase === "battle" &&
      after.phase !== "battle" &&
      after.stats.clearedWaves > before.stats.clearedWaves
    ) {
      const id = `${after.id}:${before.wave}`;
      const recorded = Object.values(adventure.daily).some((day) =>
        day.waves.includes(id),
      );
      if (!recorded) {
        const day = localDate(date),
          entry = adventure.daily[day] ?? { waves: [], missions: [] };
        adventure = replaceDay(adventure, day, {
          ...entry,
          waves: [...entry.waves, id],
        });
      }
    }
    if (
      (after.phase === "victory" || after.phase === "defeat") &&
      before.phase !== "victory" &&
      before.phase !== "defeat" &&
      !adventure.reports.some((report) => report.runId === after.id)
    ) {
      const report: BattleReport = {
        runId: after.id,
        stage: after.stage,
        difficulty: after.difficulty,
        captain: after.captain,
        day: localDate(date),
        outcome: after.phase,
        waves: after.stats.clearedWaves,
        hp: after.hp,
        maxHp: after.maxHp,
        leaksByLane: [...after.stats.leaksByLane],
        damageByHero: { ...after.stats.damageByHero },
        relics: [...after.relics],
        commands: { ...after.commands },
      };
      adventure = {
        ...adventure,
        reports: [...adventure.reports, report].slice(-MAX_REPORTS),
      };
    }
  }
  return { ...progress, defense: afterDefense, adventure };
}
