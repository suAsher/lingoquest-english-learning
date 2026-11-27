import { defenseRelics } from "../defense/catalog";
import { isCorrect } from "../learning/engine";
import { getEncounterDefinition } from "./content";
import { GUIDE_STEPS, MAX_ATTEMPTS, MAX_DAYS, MAX_REPORTS } from "./limits";
import type {
  AdventureState,
  BattleReport,
  EncounterAttempt,
  GuideStep,
} from "./types";

function invalid(): never {
  throw new Error("远征学习存档格式无效，原记录已保留。");
}
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const integer = (value: unknown, max: number, min = 0): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= min &&
  value <= max;
const unique = (value: unknown, max: number): value is unknown[] =>
  Array.isArray(value) &&
  value.length <= max &&
  new Set(value).size === value.length;
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= max &&
  value.trim() === value;
const member = <T extends string>(
  value: unknown,
  values: readonly T[],
): value is T => typeof value === "string" && values.includes(value as T);
function date(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
const attemptId = (value: unknown): value is string =>
  typeof value === "string" && /^enc-[1-9]\d{0,5}$/.test(value);
function readAttempt(
  value: unknown,
  key: string,
  sequence: number,
): EncounterAttempt {
  if (
    !record(value) ||
    !attemptId(key) ||
    Number(key.slice(4)) > sequence ||
    value.id !== key ||
    !text(value.encounterId, 80) ||
    !text(value.intentId, 40)
  )
    invalid();
  const encounter = getEncounterDefinition(value.encounterId),
    intent = encounter?.intents.find((i) => i.id === value.intentId);
  if (!intent || !integer(value.step, intent.steps.length)) invalid();
  const step = value.step;
  if (
    !Array.isArray(value.responses) ||
    value.responses.length !== value.step ||
    !unique(value.hintedSteps, intent.steps.length) ||
    value.hintedSteps.some(
      (index) => !integer(index, Math.min(step, intent.steps.length - 1)),
    ) ||
    !integer(value.mistakes, 100000) ||
    !date(value.startedOn) ||
    typeof value.rewardClaimed !== "boolean" ||
    typeof value.selfChecked !== "boolean"
  )
    invalid();
  const completed = value.step === intent.steps.length;
  if (
    (value.runId === null) !== (value.campWave === null) ||
    (value.runId !== null && !integer(value.runId, 999999, 1)) ||
    (value.campWave !== null && value.campWave !== 3 && value.campWave !== 5) ||
    (completed
      ? !date(value.completedOn) || value.completedOn < value.startedOn
      : value.completedOn !== null) ||
    (value.spokenOn !== null &&
      (!completed ||
        !date(value.spokenOn) ||
        value.spokenOn < (value.completedOn as string))) ||
    (value.rewardClaimed && (!completed || value.runId === null)) ||
    (value.selfChecked &&
      !(value.hintedSteps as number[]).some((index) => index < step))
  )
    invalid();
  if (
    value.responses.some(
      (response, index) =>
        !text(response, 500) ||
        (!intent.steps[index].answers.some((answer) =>
          isCorrect(response as string, answer),
        ) &&
          !(
            value.selfChecked && (value.hintedSteps as number[]).includes(index)
          )),
    )
  )
    invalid();
  return {
    id: key,
    encounterId: value.encounterId,
    intentId: value.intentId,
    runId: value.runId as number | null,
    campWave: value.campWave as 3 | 5 | null,
    step: value.step,
    responses: [...value.responses] as string[],
    hintedSteps: [...value.hintedSteps] as number[],
    mistakes: value.mistakes,
    startedOn: value.startedOn,
    completedOn: value.completedOn as string | null,
    rewardClaimed: value.rewardClaimed,
    selfChecked: value.selfChecked,
    spokenOn: value.spokenOn as string | null,
  };
}
function readReport(value: unknown): BattleReport {
  if (
    !record(value) ||
    !integer(value.runId, 999999, 1) ||
    !integer(value.stage, 8, 1) ||
    !member(value.difficulty, ["story", "veteran", "elite"]) ||
    !member(value.captain, ["ranger", "mage", "frost"]) ||
    !date(value.day) ||
    !member(value.outcome, ["victory", "defeat"]) ||
    !integer(value.waves, 5) ||
    !integer(value.maxHp, 250, 1) ||
    !integer(value.hp, value.maxHp) ||
    (value.outcome === "defeat") !== (value.hp === 0) ||
    !Array.isArray(value.leaksByLane) ||
    value.leaksByLane.length !== 3 ||
    value.leaksByLane.some((n) => !integer(n, 500)) ||
    !record(value.damageByHero) ||
    Object.keys(value.damageByHero).length !== 3 ||
    !["ranger", "mage", "frost"].every((kind) =>
      integer(
        (value.damageByHero as Record<string, unknown>)[kind],
        1000000000,
      ),
    ) ||
    !Array.isArray(value.relics) ||
    value.relics.length > 5 ||
    value.relics.some(
      (id) =>
        typeof id !== "string" ||
        !defenseRelics.some((relic) => relic.id === id) ||
        (value.relics as unknown[]).filter((entry) => entry === id).length >
          defenseRelics.find((relic) => relic.id === id)!.maxStacks,
    ) ||
    !record(value.commands) ||
    Object.keys(value.commands).length !== 4 ||
    !["strike", "freeze", "repair", "supply"].every((command) =>
      integer((value.commands as Record<string, unknown>)[command], 100000),
    )
  )
    invalid();
  const damage = value.damageByHero as Record<string, number>,
    commands = value.commands as Record<string, number>;
  return {
    runId: value.runId,
    stage: value.stage,
    difficulty: value.difficulty,
    captain: value.captain,
    day: value.day,
    outcome: value.outcome,
    waves: value.waves,
    hp: value.hp,
    maxHp: value.maxHp,
    leaksByLane: [...value.leaksByLane] as [number, number, number],
    damageByHero: {
      ranger: damage.ranger,
      mage: damage.mage,
      frost: damage.frost,
    },
    relics: [...value.relics] as string[],
    commands: {
      strike: commands.strike,
      freeze: commands.freeze,
      repair: commands.repair,
      supply: commands.supply,
    },
  };
}
/** Strict, bounded, append-only evidence with stable key order for storage CAS. */
export function parseAdventureState(value: unknown): AdventureState {
  if (
    !record(value) ||
    !integer(value.sequence, 999999) ||
    typeof value.guideDismissed !== "boolean" ||
    !unique(value.guideSteps, GUIDE_STEPS.length) ||
    value.guideSteps.some((step) => !member(step, GUIDE_STEPS)) ||
    !record(value.attempts) ||
    Object.keys(value.attempts).length > MAX_ATTEMPTS ||
    !record(value.daily) ||
    Object.keys(value.daily).length > MAX_DAYS ||
    !Array.isArray(value.reports) ||
    value.reports.length > MAX_REPORTS
  )
    invalid();
  const sequence = value.sequence;
  const attempts = Object.fromEntries(
    Object.entries(value.attempts).map(([id, raw]) => [
      id,
      readAttempt(raw, id, sequence),
    ]),
  );
  if (
    value.activeAttemptId !== null &&
    (!attemptId(value.activeAttemptId) || !attempts[value.activeAttemptId])
  )
    invalid();
  const waveIds = new Set<string>(),
    missionIds = new Set<string>();
  const daily = Object.fromEntries(
    Object.entries(value.daily).map(([day, raw]) => {
      if (
        !date(day) ||
        !record(raw) ||
        !unique(raw.waves, 5000) ||
        !unique(raw.missions, MAX_ATTEMPTS) ||
        (!raw.waves.length && !raw.missions.length)
      )
        invalid();
      const waves = raw.waves as unknown[],
        missions = raw.missions as unknown[];
      for (const id of waves) {
        if (
          typeof id !== "string" ||
          !/^([1-9]\d{0,5}):[1-5]$/.test(id) ||
          waveIds.has(id)
        )
          invalid();
        waveIds.add(id);
      }
      for (const id of missions) {
        if (
          !attemptId(id) ||
          !attempts[id] ||
          attempts[id].completedOn !== day ||
          missionIds.has(id)
        )
          invalid();
        missionIds.add(id);
      }
      return [
        day,
        { waves: [...waves] as string[], missions: [...missions] as string[] },
      ];
    }),
  );
  if (
    Object.values(attempts).some(
      (attempt) => attempt.completedOn && !missionIds.has(attempt.id),
    )
  )
    invalid();
  const reports = value.reports.map(readReport);
  if (new Set(reports.map((report) => report.runId)).size !== reports.length)
    invalid();
  return {
    sequence: value.sequence,
    guideDismissed: value.guideDismissed,
    guideSteps: [...value.guideSteps] as GuideStep[],
    attempts,
    activeAttemptId: value.activeAttemptId as string | null,
    daily,
    reports,
  };
}
