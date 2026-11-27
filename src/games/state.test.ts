import { describe, expect, it } from "vitest";
import { createInitialGames } from "./defaults";
import { createInitialProgress } from "../learning/engine";
import { learningUnits } from "../path";
import { startGame, submitGameAnswer } from "./engine";
import { getGameBoard } from "./rounds";
import { parseGameState } from "./state";
import type { GameState } from "./types";

const now = new Date("2026-10-28T12:00:00");
function started() {
  return startGame(createInitialProgress(), "match", {}, now).games;
}
function changed(mutator: (data: any) => void, source: GameState = started()) {
  const data = structuredClone(source);
  mutator(data);
  return data;
}

describe("strict bounded game backup parsing", () => {
  it("round-trips all three verified modes and rejects a non-prefix solved listening record", () => {
    let progress = createInitialProgress();
    for (const mode of ["match", "build", "listen"] as const) {
      progress = startGame(progress, mode, {}, now);
      const run = progress.games.sessions[mode]!;
      for (const q of getGameBoard(mode, run).questions) {
        progress = submitGameAnswer(
          progress,
          mode,
          run.seed,
          q.id,
          mode === "build" ? q.sentence : q.id,
          now,
        ).progress;
        expect(parseGameState(progress.games)).toEqual(progress.games);
      }
    }
    const next = startGame(progress, "listen", { restart: true }, now);
    expect(() =>
      parseGameState(
        changed((data) => {
          const run = data.sessions.listen;
          run.results[run.wordIds[1]].answer = run.wordIds[1];
        }, next.games),
      ),
    ).toThrow();
  });
  it("clones valid empty, active, completed, checkpoint and daily self-check states", () => {
    expect(parseGameState(createInitialGames())).toEqual(createInitialGames());
    let p = startGame(createInitialProgress(), "match", {}, now);
    const run = p.games.sessions.match!;
    for (const q of getGameBoard("match", run).questions)
      p = submitGameAnswer(p, "match", run.seed, q.id, q.id, now).progress;
    const games = {
      ...p.games,
      spokenDays: ["2026-10-28"],
      dailyPlan: {
        day: "2026-10-28",
        unitId: learningUnits[0].id,
        task: { kind: "course" as const, id: learningUnits[0].course.id },
        learningDone: true,
      },
    };
    const parsed = parseGameState(games);
    expect(parsed).toEqual(games);
    expect(parsed).not.toBe(games);
    expect(parsed.sessions.match!.results).not.toBe(
      games.sessions.match!.results,
    );
    expect(
      parseGameState({
        ...games,
        dailyPlan: {
          ...games.dailyPlan,
          task: { kind: "course", id: "checkpoint-foundation" },
        },
      }).dailyPlan?.task.id,
    ).toBe("checkpoint-foundation");
    expect(
      parseGameState({
        ...games,
        dailyPlan: {
          ...games.dailyPlan,
          task: { kind: "scenario", id: learningUnits[0].scenario.id },
        },
      }).dailyPlan?.task.kind,
    ).toBe("scenario");
  });
  it("rejects unsafe shapes, logs, unsupported modes and invented daily targets", () => {
    const bad: unknown[] = [
      null,
      [],
      {},
      ...[
        (s: any) => (s.sequence = -1),
        (s: any) => (s.sequence = 1_000_001),
        (s: any) => (s.minutes = 5),
        (s: any) => (s.sessions.cheat = s.sessions.match),
        (s: any) => (s.log = { "2026-10-28": ["match", "match"] }),
        (s: any) => (s.log = { "2026-10-28": ["cheat"] }),
        (s: any) => (s.log = { "2026-02-30": ["match"] }),
        (s: any) => (s.log = { "2026-10-28": [] }),
        (s: any) => (s.spokenDays = ["2026-10-28", "2026-10-28"]),
        (s: any) => (s.spokenDays = ["not-a-date"]),
        (s: any) =>
          (s.dailyPlan = {
            day: "2026-10-28",
            unitId: "missing",
            task: { kind: "course", id: "path-introductions" },
            learningDone: false,
          }),
        (s: any) =>
          (s.dailyPlan = {
            day: "2026-10-28",
            unitId: learningUnits[0].id,
            task: { kind: "course", id: "missing" },
            learningDone: false,
          }),
        (s: any) =>
          (s.dailyPlan = {
            day: "2026-10-28",
            unitId: learningUnits[0].id,
            task: { kind: "scenario", id: "checkpoint-foundation" },
            learningDone: false,
          }),
        (s: any) =>
          (s.dailyPlan = {
            day: "2026-10-28",
            unitId: learningUnits[0].id,
            task: { kind: "lesson", id: "hello" },
            learningDone: false,
          }),
      ].map((fn) => changed(fn)),
    ];
    for (const data of bad) expect(() => parseGameState(data)).toThrow();
  });
  it("rejects malformed frozen questions, incorrect saved answers and future seeds", () => {
    const invalids = [
      (s: any) => (s.sessions.match.seed = 0),
      (s: any) => (s.sessions.match.seed = s.sequence + 1),
      (s: any) => (s.sessions.match.unitId = "missing"),
      (s: any) => (s.sessions.match.startedOn = "2026-13-01"),
      (s: any) => (s.sessions.match.wordIds[1] = s.sessions.match.wordIds[0]),
      (s: any) => (s.sessions.match.wordIds[0] = "unknown"),
      (s: any) => delete s.sessions.match.results[s.sessions.match.wordIds[0]],
      (s: any) =>
        (s.sessions.match.results.unknown = {
          answer: null,
          mistakes: 0,
          hinted: false,
        }),
      (s: any) =>
        (s.sessions.match.results[s.sessions.match.wordIds[0]].answer =
          s.sessions.match.wordIds[1]),
      (s: any) =>
        (s.sessions.match.results[s.sessions.match.wordIds[0]].mistakes = -1),
      (s: any) =>
        (s.sessions.match.results[s.sessions.match.wordIds[0]].mistakes =
          100_001),
      (s: any) =>
        (s.sessions.match.results[s.sessions.match.wordIds[0]].hinted = "yes"),
      (s: any) =>
        s.sessions.match.wordIds.forEach(
          (id: string) => (s.sessions.match.results[id].answer = id),
        ),
    ];
    for (const fn of invalids)
      expect(() => parseGameState(changed(fn))).toThrow();
    const p = startGame(
      startGame(createInitialProgress(), "match", {}, now),
      "listen",
      {},
      now,
    );
    expect(() =>
      parseGameState(
        changed(
          (s) => (s.sessions.listen.seed = s.sessions.match.seed),
          p.games,
        ),
      ),
    ).toThrow();
  });
});
