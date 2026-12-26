import { parseEvidenceState } from "./evidence";
import { parseChallengeState } from "../study/challenge";
import { parseFocusState } from "../study/causes";
import { parseMonthState } from "../study/month";
import { parseRouteState } from "../study/route";
import { parseStarterState } from "../study/starter";
import { allClips as clips } from "./content-registry";
import { allExperiencePhrases as experiencePhrases } from "./content-registry";
import type {
  ActivityId,
  ActivitySession,
  ExperienceState,
} from "../experience/types";
import { getActivityDefinition, getActivityIds } from "./activity-catalog";
import { allWords } from "./catalog";
import { lessons } from "./curriculum";
import { createInitialProgress, isCorrect } from "./engine";
import type { DailyStats, Progress, ReviewCard } from "./types";
import { createInitialGames } from "../games/defaults";
import { parseGameState } from "../games/state";
import { createInitialAdventure } from "../adventure/defaults";
import { parseAdventureState } from "../adventure/state";
import { createInitialDefense } from "../defense/defaults";
import { parseDefenseState } from "../defense/state";
import { createCoachState, ingestConversationEvidence } from "../coach/engine";
import { parseCoachState } from "../coach/state";
import { parseConversationState } from "../conversation/state";
import { parsePracticeState } from "../practice/state";
import { parseHarborState } from "../harbor/state";
import { parseReaderState } from "../reader/state";
import { parseVocabState } from "../vocab/state";
import { parseListenState } from "../listen/state";
import { parseStudyPrefs } from "../study/support";

const INVALID = "学习存档格式无效，请选择从本应用导出的 JSON 文件。";
const lessonIds = lessons.map((lesson) => lesson.id);
const phraseIds = experiencePhrases.map((phrase) => phrase.id);
const wordIds = allWords.map((word) => word.id);

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function integer(value: unknown, max: number): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= max
  );
}
function dateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
function ids(value: unknown, allowed: string[]): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= allowed.length &&
    new Set(value).size === value.length &&
    value.every((id) => typeof id === "string" && allowed.includes(id))
  );
}
function ledger(
  value: unknown,
  allowed: string[],
): value is Record<string, string[]> {
  return (
    record(value) &&
    Object.keys(value).length <= 20_000 &&
    Object.entries(value).every(
      ([day, entries]) => dateString(day) && ids(entries, allowed),
    )
  );
}

function readSessions(
  value: unknown,
  completed: string[],
): Record<string, ActivitySession> {
  if (!record(value) || Object.keys(value).length > getActivityIds().length)
    throw new Error(INVALID);
  return Object.fromEntries(
    Object.entries(value).map(([id, raw]) => {
      const definition = getActivityDefinition(id);
      if (
        !definition ||
        !record(raw) ||
        !integer(raw.index, definition.questions.length) ||
        !integer(raw.mistakes, 100_000) ||
        !Array.isArray(raw.answers) ||
        raw.answers.length !== raw.index ||
        raw.answers.some(
          (answer, index) =>
            typeof answer !== "string" ||
            answer.length > 500 ||
            !definition.questions[index].answers.some((expected) =>
              isCorrect(answer, expected),
            ),
        ) ||
        (raw.index === definition.questions.length &&
          !completed.includes(id)) ||
        (raw.slide !== undefined &&
          (definition.kind !== "course" ||
            !integer(raw.slide, definition.slideCount)))
      )
        throw new Error(INVALID);
      return [
        id,
        {
          index: raw.index,
          answers: [...raw.answers] as string[],
          mistakes: raw.mistakes,
          ...(raw.slide === undefined ? {} : { slide: raw.slide as number }),
        },
      ];
    }),
  );
}

function readExperience(
  value: unknown,
  watchedRequired: boolean,
): ExperienceState {
  const activityIds = getActivityIds();
  if (
    !record(value) ||
    !ids(value.savedPhraseIds, phraseIds) ||
    !ids(value.completedActivities, activityIds) ||
    !ledger(value.activityLog, activityIds) ||
    (watchedRequired &&
      !ids(
        value.watchedClipIds,
        clips.map((clip) => clip.id),
      )) ||
    (value.lastClipId !== null &&
      (typeof value.lastClipId !== "string" ||
        !clips.some((clip) => clip.id === value.lastClipId)))
  )
    throw new Error(INVALID);
  const completed = value.completedActivities;
  const entries = Object.values(value.activityLog).flat();
  if (
    completed.some((id) => !entries.includes(id)) ||
    entries.some((id) => !completed.includes(id)) ||
    completed.some((id) =>
      getActivityDefinition(id)!.phraseIds.some(
        (phraseId) => !(value.savedPhraseIds as string[]).includes(phraseId),
      ),
    )
  )
    throw new Error(INVALID);
  return {
    savedPhraseIds: [...value.savedPhraseIds],
    completedActivities: [...completed] as ActivityId[],
    activityLog: Object.fromEntries(
      Object.entries(value.activityLog).map(([day, activities]) => [
        day,
        [...activities] as ActivityId[],
      ]),
    ),
    sessions: readSessions(value.sessions, completed),
    lastClipId: value.lastClipId as string | null,
    watchedClipIds: watchedRequired
      ? [...(value.watchedClipIds as string[])]
      : [],
  };
}

function readHistory(
  value: unknown,
  legacy: boolean,
): Record<string, DailyStats> {
  if (!record(value) || Object.keys(value).length > 20_000)
    throw new Error(INVALID);
  const maxXP =
    lessons.length * 30 +
    allWords.length * 5 +
    15 +
    getActivityIds().reduce(
      (sum, id) => sum + getActivityDefinition(id)!.xp,
      0,
    );
  return Object.fromEntries(
    Object.entries(value).map(([day, raw]) => {
      if (
        !dateString(day) ||
        !record(raw) ||
        !integer(raw.xp, maxXP) ||
        !integer(raw.lessons, lessons.length) ||
        !integer(raw.reviews, allWords.length) ||
        (!legacy && !integer(raw.activities, getActivityIds().length + 3))
      )
        throw new Error(INVALID);
      return [
        day,
        {
          xp: raw.xp,
          lessons: raw.lessons,
          reviews: raw.reviews,
          activities: legacy ? 0 : (raw.activities as number),
        },
      ];
    }),
  );
}

function readReviews(
  value: unknown,
  completed: string[],
  savedPhraseIds: string[],
): Record<string, ReviewCard> {
  const learned = [
    ...lessons
      .filter((lesson) => completed.includes(lesson.id))
      .flatMap((lesson) => lesson.words.map((word) => word.id)),
    ...savedPhraseIds,
  ];
  if (!record(value) || Object.keys(value).length !== learned.length)
    throw new Error(INVALID);
  return Object.fromEntries(
    Object.entries(value).map(([id, raw]) => {
      if (
        !learned.includes(id) ||
        !record(raw) ||
        raw.wordId !== id ||
        !dateString(raw.due) ||
        !integer(raw.interval, 30) ||
        ![0, 1, 3, 7, 14, 30].includes(raw.interval) ||
        !integer(raw.streak, 100_000)
      )
        throw new Error(INVALID);
      return [
        id,
        {
          wordId: id,
          due: raw.due,
          interval: raw.interval,
          streak: raw.streak,
        },
      ];
    }),
  );
}

export function parseProgressData(data: unknown): Progress {
  if (
    !record(data) ||
    ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].includes(data.version as number) ||
    typeof data.name !== "string" ||
    !data.name.trim() ||
    data.name.length > 24 ||
    !integer(data.dailyGoal, 300) ||
    data.dailyGoal < 10 ||
    !integer(data.xp, 100_000_000) ||
    !ids(data.completedLessons, lessonIds) ||
    !ledger(data.completions, lessonIds) ||
    !ledger(data.reviewLog, wordIds)
  )
    throw new Error(INVALID);
  const legacy = data.version === 1;
  if (legacy && data.experience !== undefined) throw new Error(INVALID);
  const experience = legacy
    ? createInitialProgress().experience
    : readExperience(data.experience, Number(data.version) >= 4);
  const games =
    Number(data.version) >= 6
      ? parseGameState(data.games)
      : createInitialGames();
  const defense =
    Number(data.version) >= 7
      ? parseDefenseState(data.defense, data.version === 7)
      : createInitialDefense();
  const adventure =
    Number(data.version) >= 8
      ? parseAdventureState(data.adventure)
      : createInitialAdventure();
  const history = readHistory(data.history, legacy);
  const completed = data.completedLessons;
  if (completed.some((id, index) => id !== lessonIds[index]))
    throw new Error(INVALID);
  const reviews = readReviews(
    data.reviews,
    completed,
    experience.savedPhraseIds,
  );
  const completions = data.completions,
    reviewLog = data.reviewLog;
  const completionEntries = Object.entries(completions);
  if (
    completionEntries.some(
      ([day, entries]) =>
        !history[day] || entries.some((id) => !completed.includes(id)),
    ) ||
    completed.some(
      (id) => !completionEntries.some(([, entries]) => entries.includes(id)),
    ) ||
    Object.entries(reviewLog).some(
      ([day, entries]) => !history[day] || entries.some((id) => !reviews[id]),
    ) ||
    Object.keys(experience.activityLog).some((day) => !history[day]) ||
    Object.keys(games.log).some((day) => !history[day])
  )
    throw new Error(INVALID);
  const total = Object.entries(history).reduce((sum, [day, stats]) => {
    const activities = experience.activityLog[day] ?? [];
    const gameCount = games.log[day]?.length ?? 0;
    if (
      stats.lessons !== (completions[day] ?? []).length ||
      stats.reviews !== (reviewLog[day] ?? []).length ||
      stats.activities !== activities.length + gameCount
    )
      throw new Error(INVALID);
    const activityXP = activities.reduce(
      (xp, id) => xp + getActivityDefinition(id)!.xp,
      0,
    );
    if (
      stats.xp !==
      stats.lessons * 30 + stats.reviews * 5 + activityXP + gameCount * 5
    )
      throw new Error(INVALID);
    return sum + stats.xp;
  }, 0);
  if (total !== data.xp) throw new Error(INVALID);
  const conversation =
    Number(data.version) >= 11 && data.conversation !== undefined
      ? parseConversationState(data.conversation)
      : undefined;
  const coach =
    data.version === 12 && data.coach !== undefined
      ? parseCoachState(data.coach)
      : conversation
        ? ingestConversationEvidence(createCoachState(), conversation)
        : createCoachState();
  return {
    version: 12,
    name: data.name.trim(),
    dailyGoal: data.dailyGoal,
    xp: data.xp,
    completedLessons: [...completed],
    history,
    reviews,
    completions: Object.fromEntries(
      completionEntries.map(([day, entries]) => [day, [...entries]]),
    ),
    reviewLog: Object.fromEntries(
      Object.entries(reviewLog).map(([day, entries]) => [day, [...entries]]),
    ),
    experience,
    games,
    defense,
    adventure,
    coach,
    ...(conversation ? { conversation } : {}),
    ...(data.practice === undefined
      ? {}
      : { practice: parsePracticeState(data.practice) }),
    ...(data.harbor === undefined
      ? {}
      : { harbor: parseHarborState(data.harbor) }),
    ...(data.starter === undefined
      ? {}
      : { starter: parseStarterState(data.starter) }),
    ...(data.evidence === undefined
      ? {}
      : { evidence: parseEvidenceState(data.evidence) }),
    ...(data.challenge === undefined
      ? {}
      : { challenge: parseChallengeState(data.challenge) }),
    ...(data.route === undefined ? {} : { route: parseRouteState(data.route) }),
    ...(data.focus === undefined ? {} : { focus: parseFocusState(data.focus) }),
    ...(data.month === undefined ? {} : { month: parseMonthState(data.month) }),
    ...(data.reader === undefined
      ? {}
      : { reader: parseReaderState(data.reader) }),
    ...(data.vocab === undefined ? {} : { vocab: parseVocabState(data.vocab) }),
    ...(data.listen === undefined
      ? {}
      : { listen: parseListenState(data.listen) }),
    ...(data.prefs === undefined ? {} : { prefs: parseStudyPrefs(data.prefs) }),
  };
}
