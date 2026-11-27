import { describe, expect, it } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { learningUnits } from "../path";
import { startGame, submitGameAnswer, revealGameHint } from "./engine";
import { getGameBoard, getGameSummary } from "./rounds";
import { GAME_MODES, type GameMode } from "./types";
import type { Progress } from "../learning/types";

const today = new Date("2026-10-28T12:00:00");
function finish(progress: Progress, mode: GameMode, date = today) {
  let latest = progress;
  const session = latest.games.sessions[mode]!;
  const board = getGameBoard(mode, session);
  let awarded = 0;
  for (const question of board.questions) {
    const result = submitGameAnswer(
      latest,
      mode,
      session.seed,
      question.id,
      mode === "build" ? question.sentence : question.id,
      date,
    );
    latest = result.progress;
    awarded += result.awardedXP;
  }
  return { progress: latest, awarded };
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

describe("verified language game rewards and resume", () => {
  it("credits an unfinished overnight round to its actual completion day and requires a new round next day", () => {
    const p = startGame(createInitialProgress(), "listen", {}, today);
    const run = p.games.sessions.listen!;
    const q = getGameBoard("listen", run).questions[0];
    const partial = submitGameAnswer(
      p,
      "listen",
      run.seed,
      q.id,
      q.id,
      today,
    ).progress;
    const tomorrow = new Date("2026-10-29T12:00:00");
    const completed = finish(partial, "listen", tomorrow).progress;
    expect(completed.games.log[localDate(today)]).toBeUndefined();
    expect(completed.games.log[localDate(tomorrow)]).toEqual(["listen"]);
    expect(completed.history[localDate(tomorrow)].xp).toBe(5);
    const after = new Date("2026-10-30T12:00:00");
    expect(finish(completed, "listen", after).awarded).toBe(0);
    expect(() =>
      startGame(
        { ...p, games: { ...p.games, sequence: 1_000_000 } },
        "listen",
        { restart: true },
        today,
      ),
    ).toThrow(/上限/);
    expect(() =>
      startGame(p, "listen", { restart: true }, new Date(NaN)),
    ).toThrow(/日期/);
  });
  it("awards only fully solved modes, once per day, without pretending new cards are learned", () => {
    let p = createInitialProgress();
    for (const mode of GAME_MODES) {
      p = startGame(p, mode, {}, today);
      expect(p.xp).toBe(GAME_MODES.indexOf(mode) * 5);
      const result = finish(p, mode);
      p = result.progress;
      expect(result.awarded).toBe(5);
      expect(finish(p, mode).awarded).toBe(0);
    }
    expect(p.xp).toBe(15);
    expect(p.games.log[localDate(today)]).toEqual([...GAME_MODES]);
    expect(p.history[localDate(today)]).toEqual({
      xp: 15,
      lessons: 0,
      reviews: 0,
      activities: 3,
    });
    expect(p.reviews).toEqual({});
    expect(p.experience.completedActivities).toEqual([]);
    p = startGame(p, "match", { restart: true }, today);
    expect(finish(p, "match").awarded).toBe(0);
    const tomorrow = new Date("2026-10-29T12:00:00");
    p = startGame(p, "match", { restart: true }, tomorrow);
    const next = finish(p, "match", tomorrow);
    expect(next.awarded).toBe(5);
    expect(next.progress.xp).toBe(20);
  });
  it("resumes a frozen round even when another unit is requested and rejects stale board actions", () => {
    const p = startGame(createInitialProgress(), "build", {}, today);
    const before = JSON.stringify(p);
    expect(startGame(p, "build", { unitId: learningUnits[10].id }, today)).toBe(
      p,
    );
    const board = getGameBoard("build", p.games.sessions.build!);
    const newer = startGame(p, "build", { restart: true }, today);
    expect(() =>
      submitGameAnswer(
        newer,
        "build",
        board.seed,
        board.questions[0].id,
        board.questions[0].sentence,
        today,
      ),
    ).toThrow(/更新/);
    expect(() =>
      revealGameHint(newer, "build", board.seed, board.questions[0].id),
    ).toThrow(/更新/);
    expect(JSON.stringify(p)).toBe(before);
    expect(() => startGame(p, "match", { unitId: "missing" }, today)).toThrow();
  });
  it("records retries and help immutably, permits free matching, and keeps other modes ordered", () => {
    const p = freeze(startGame(createInitialProgress(), "match", {}, today));
    const session = p.games.sessions.match!;
    const board = getGameBoard("match", session);
    let result = submitGameAnswer(
      p,
      "match",
      session.seed,
      board.questions[2].id,
      board.questions[1].id,
      today,
    );
    expect(result.correct).toBe(false);
    expect(result.awardedXP).toBe(0);
    expect(
      p.games.sessions.match!.results[board.questions[2].id].mistakes,
    ).toBe(0);
    let latest = revealGameHint(
      result.progress,
      "match",
      session.seed,
      board.questions[2].id,
    );
    expect(
      revealGameHint(latest, "match", session.seed, board.questions[2].id),
    ).toBe(latest);
    result = submitGameAnswer(
      latest,
      "match",
      session.seed,
      board.questions[2].id,
      board.questions[2].id,
      today,
    );
    latest = result.progress;
    expect(getGameSummary("match", latest.games.sessions.match!)).toMatchObject(
      { solved: 1, firstTry: 0, hinted: 1, mistakes: 1, complete: false },
    );
    for (const mode of ["build", "listen"] as const) {
      const started = startGame(latest, mode, {}, today);
      const b = getGameBoard(mode, started.games.sessions[mode]!);
      expect(() =>
        submitGameAnswer(
          started,
          mode,
          b.seed,
          b.questions[1].id,
          mode === "build" ? b.questions[1].sentence : b.questions[1].id,
          today,
        ),
      ).toThrow(/下一题|当前/);
    }
    expect(() =>
      submitGameAnswer(latest, "match", session.seed, "missing", "bad", today),
    ).toThrow();
    expect(() =>
      submitGameAnswer(
        latest,
        "match",
        session.seed,
        board.questions[0].id,
        "missing",
        today,
      ),
    ).toThrow();
    expect(() =>
      submitGameAnswer(
        latest,
        "match",
        session.seed,
        board.questions[0].id,
        "",
        today,
      ),
    ).toThrow();
  });
});
