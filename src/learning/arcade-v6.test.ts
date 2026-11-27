import { beforeEach, describe, expect, it, vi } from "vitest";
import { completeLesson, createInitialProgress, reviewWord } from "./engine";
import { markClipWatched, submitActivityAnswer } from "./experience";
import { startGame, submitGameAnswer } from "../games/engine";
import { getGameBoard } from "../games/rounds";
import type { GameMode } from "../games/types";
import type { Progress } from "./types";
import { createProfile } from "./profiles";
import { lessons } from "./curriculum";
import { learningUnits } from "../path";
import {
  STORAGE_KEY,
  PREVIOUS_STORAGE_KEY,
  PREVIOUS_V4_STORAGE_KEY,
  getProfileStorageKey,
  getLegacyProfileStorageKeys,
  loadProgress,
  loadProgressWithStatus,
  saveProgress,
  parseProgress,
  SaveConflictError,
} from "./storage";

const profile = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
function oldFive() {
  const current = markClipWatched(
    completeLesson(createInitialProgress(), "hello", 4, 4),
    "coffee",
  );
  const { games: _games, ...old } = current as typeof current & {
    games?: unknown;
  };
  return { ...old, version: 5 };
}
describe("retained arcade saves through v8 migration", () => {
  it("isolates v8 while preserving every previous source in priority order", () => {
    expect(createInitialProgress().version).toBe(12);
    expect(STORAGE_KEY).toBe("lingoquest.progress.v12");
    expect(PREVIOUS_STORAGE_KEY).toBe("lingoquest.progress.v5");
    expect(PREVIOUS_V4_STORAGE_KEY).toBe("lingoquest.progress.v4");
    expect(getProfileStorageKey(profile)).toBe(
      `lingoquest.profile.${profile}.progress.v12`,
    );
    expect(getLegacyProfileStorageKeys()).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(
        (v) => `lingoquest.progress.v${v}`,
      ),
    );
    expect(getLegacyProfileStorageKeys(profile)).toEqual(
      [11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map(
        (v) => `lingoquest.profile.${profile}.progress.v${v}`,
      ),
    );
  });
  it("migrates populated v5 default/named saves and retains original bytes", () => {
    for (const id of ["default", profile]) {
      const key =
        id === "default"
          ? PREVIOUS_STORAGE_KEY
          : `lingoquest.profile.${id}.progress.v5`;
      const old = oldFive();
      const raw = JSON.stringify(old);
      localStorage.setItem(key, raw);
      const loaded = loadProgress(id);
      expect(loaded.version).toBe(12);
      expect(loaded.xp).toBe(30);
      expect(loaded.experience.watchedClipIds).toEqual(["coffee"]);
      expect(loaded.games).toEqual({
        sequence: 0,
        minutes: 15,
        sessions: {},
        log: {},
        spokenDays: [],
        dailyPlan: null,
      });
      saveProgress({ ...loaded, name: "继续游戏学习" }, loaded, id);
      expect(localStorage.getItem(key)).toBe(raw);
      expect(
        JSON.parse(localStorage.getItem(getProfileStorageKey(id))!).version,
      ).toBe(12);
    }
  });
  it("never hides corruption in the newest retained source", () => {
    localStorage.setItem(
      PREVIOUS_V4_STORAGE_KEY,
      JSON.stringify({ ...oldFive(), version: 4 }),
    );
    localStorage.setItem(PREVIOUS_STORAGE_KEY, "{bad-v5");
    expect(loadProgressWithStatus().error).toBeTruthy();
    expect(localStorage.getItem(PREVIOUS_STORAGE_KEY)).toBe("{bad-v5");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  });
  it("protects the first v8 write when an active v5 source changed", () => {
    const original = JSON.stringify(oldFive());
    localStorage.setItem(PREVIOUS_STORAGE_KEY, original);
    const loaded = loadProgress();
    localStorage.setItem(
      PREVIOUS_STORAGE_KEY,
      JSON.stringify({ ...oldFive(), name: "另一窗口" }),
    );
    expect(() => saveProgress({ ...loaded, name: "过时写入" }, loaded)).toThrow(
      SaveConflictError,
    );
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadProgress().name).toBe("另一窗口");
  });
  it("does not reuse a profile UUID whose v5 data is retained", async () => {
    const key = `lingoquest.profile.${profile}.progress.v5`,
      raw = JSON.stringify(oldFive());
    localStorage.setItem(key, raw);
    const fresh = "22222222-2222-4222-8222-222222222222";
    vi.spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(profile)
      .mockReturnValueOnce(fresh);
    expect(await createProfile("新伙伴")).toBe(fresh);
    expect(localStorage.getItem(key)).toBe(raw);
  });
  it("requires the game state in v6 and newer but accepts old game-free saves", () => {
    expect(parseProgress(JSON.stringify(oldFive())).version).toBe(12);
    const { games: _games, ...without } = createInitialProgress();
    expect(() => parseProgress(JSON.stringify(without))).toThrow();
  });
  it("reconciles each game with the existing history and rejects invented rewards", () => {
    const date = new Date(2026, 9, 28, 12);
    let progress = createInitialProgress();
    for (const mode of ["match", "build", "listen"] as const) {
      progress = finishGame(progress, mode, date);
      expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    }
    expect(progress.xp).toBe(15);
    expect(progress.history["2026-10-28"].activities).toBe(3);
    const badXp = {
      ...progress,
      xp: 20,
      history: { "2026-10-28": { ...progress.history["2026-10-28"], xp: 20 } },
    };
    expect(() => parseProgress(JSON.stringify(badXp))).toThrow();
    expect(() =>
      parseProgress(JSON.stringify({ ...progress, history: {} })),
    ).toThrow();
    expect(() =>
      parseProgress(
        JSON.stringify({
          ...progress,
          games: {
            ...progress.games,
            log: { "2026-10-28": ["match", "match"] },
          },
        }),
      ),
    ).toThrow();
    expect(() =>
      parseProgress(
        JSON.stringify({
          ...progress,
          history: {
            "2026-10-28": { ...progress.history["2026-10-28"], activities: 0 },
          },
        }),
      ),
    ).toThrow();
  });
  it("keeps unfinished boards and saved daily choices in a backup round trip", () => {
    let progress = startGame(
      createInitialProgress(),
      "build",
      {},
      new Date(2026, 9, 28),
    );
    const session = progress.games.sessions.build!;
    const question = getGameBoard("build", session).questions[0];
    progress = submitGameAnswer(
      progress,
      "build",
      session.seed,
      question.id,
      question.sentence,
      new Date(2026, 9, 28),
    ).progress;
    const loaded = parseProgress(JSON.stringify(progress));
    expect(loaded).toEqual(progress);
    expect(loaded.xp).toBe(0);
    expect(loaded.games.sessions.build!.results[question.id].answer).toBe(
      question.sentence,
    );
  });
  it("keeps one consistent ledger across games, lessons, courses and explicit card review", () => {
    const date = new Date(2026, 9, 28, 12);
    let progress = completeLesson(createInitialProgress(), "hello", 4, 4, date);
    progress = finishGame(progress, "match", date);
    const course = learningUnits[0].course;
    for (const check of course.checks)
      progress = submitActivityAnswer(
        progress,
        `course:${course.id}`,
        check.answer,
        date,
      ).progress;
    progress = reviewWord(progress, lessons[0].words[0].id, true, date);
    expect(progress.xp).toBe(55);
    expect(progress.history["2026-10-28"]).toEqual({
      xp: 55,
      lessons: 1,
      reviews: 1,
      activities: 2,
    });
    expect(parseProgress(JSON.stringify(progress))).toEqual(progress);
    expect(finishGame(progress, "match", date).xp).toBe(55);
  });
});

function finishGame(progress: Progress, mode: GameMode, date: Date): Progress {
  let next = startGame(progress, mode, { restart: true }, date);
  const session = next.games.sessions[mode]!;
  for (const question of getGameBoard(mode, session).questions) {
    next = submitGameAnswer(
      next,
      mode,
      session.seed,
      question.id,
      mode === "build" ? question.sentence : question.id,
      date,
    ).progress;
  }
  return next;
}
