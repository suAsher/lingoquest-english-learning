import { describe, expect, it } from "vitest";
import { learningUnits } from "../path";
import { createInitialProgress } from "../learning/engine";
import { collectPhrase } from "../learning/experience";
import { createInitialGames } from "./defaults";
import { getGameBoard, getGameSummary } from "./rounds";
import { selectGameWords } from "./catalog";
import { GAME_MODES, type GameSession } from "./types";

const date = new Date("2026-10-28T12:00:00");
function session(
  mode: (typeof GAME_MODES)[number],
  unitId: string,
): GameSession {
  const words = selectGameWords(
    { ...createInitialProgress(), games: createInitialGames() },
    mode,
    unitId,
    7,
    date,
  );
  return {
    unitId,
    seed: 7,
    startedOn: "2026-10-28",
    wordIds: words.map((word) => word.id),
    results: Object.fromEntries(
      words.map((word) => [
        word.id,
        { answer: null, mistakes: 0, hinted: false },
      ]),
    ),
  };
}
describe("frozen language game boards", () => {
  it("has playable, unambiguous content for all twenty-six units and all modes", () => {
    for (const unit of learningUnits)
      for (const mode of GAME_MODES) {
        const run = session(mode, unit.id);
        const board = getGameBoard(mode, run);
        expect(board.questions).toHaveLength(mode === "match" ? 4 : 3);
        expect(
          new Set(board.questions.map((q) => q.english.toLowerCase())).size,
        ).toBe(board.questions.length);
        expect(new Set(board.choices.map((q) => q.label)).size).toBe(
          board.choices.length,
        );
        if (mode === "build")
          for (const question of board.questions) {
            expect(question.tokens.length).toBeGreaterThanOrEqual(3);
            expect(question.tokens.length).toBeLessThanOrEqual(14);
            expect(new Set(question.tokens.map((token) => token.id)).size).toBe(
              question.tokens.length,
            );
            expect(
              question.tokens.map((token) => token.text).join(" "),
            ).not.toBe(question.sentence);
          }
        if (mode === "match")
          expect(
            board.choices.every(
              (choice, i) => choice.id !== board.questions[i].id,
            ),
          ).toBe(true);
        expect(getGameBoard(mode, structuredClone(run))).toEqual(board);
        expect(getGameSummary(mode, run).complete).toBe(false);
      }
  });
  it("prefers due learned cards before filling from the selected unit without changing progress", () => {
    const ids = learningUnits[5].words.slice(0, 4).map((word) => word.id);
    const progress = ids.reduce(
      (p, id) => collectPhrase(p, id, date),
      createInitialProgress(),
    );
    const before = JSON.stringify(progress);
    const picked = selectGameWords(
      progress,
      "match",
      learningUnits[0].id,
      9,
      date,
    );
    expect(new Set(picked.map((word) => word.id))).toEqual(new Set(ids));
    expect(JSON.stringify(progress)).toBe(before);
  });
  it("gives repeated tokens separate identities and creates more than one arrangement", () => {
    const run = session("build", learningUnits[0].id);
    const boards = Array.from({ length: 8 }, (_, index) =>
      getGameBoard("build", { ...run, seed: index + 1 }),
    );
    expect(
      new Set(boards.map((board) => JSON.stringify(board.questions[0].tokens)))
        .size,
    ).toBeGreaterThan(1);
    expect(() =>
      getGameBoard("build", { ...run, wordIds: ["unknown"] }),
    ).toThrow();
    expect(() =>
      selectGameWords(createInitialProgress(), "match", "unknown", 1, date),
    ).toThrow();
    expect(() =>
      getGameBoard("match", {
        ...session("match", learningUnits[0].id),
        seed: 0,
      }),
    ).toThrow();
  });
  it("does not present a malformed saved answer as a successful first try", () => {
    const run = session("match", learningUnits[0].id);
    const first = run.wordIds[0];
    const malformed = {
      ...run,
      results: {
        ...run.results,
        [first]: { answer: "invalid", mistakes: 0, hinted: false },
      },
    };
    expect(getGameSummary("match", malformed)).toMatchObject({
      solved: 0,
      firstTry: 0,
      complete: false,
    });
  });
});
