import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { collectPhrase } from "../learning/experience";
import { learningUnits } from "../path";
import { getGameBoard } from "../games/rounds";
import type { Progress } from "../learning/types";
import { useArcadeActions } from "./useArcadeActions";

afterEach(cleanup);
function setup(save = true, initial = createInitialProgress()) {
  let stored = initial;
  const notify = vi.fn();
  const update = vi.fn(async (change: (latest: Progress) => Progress) => {
    const next = change(stored);
    if (save) stored = next;
    return save;
  });
  const hook = renderHook(() =>
    useArcadeActions({ progress: stored, update, notify }),
  );
  return { ...hook, notify, update, read: () => stored };
}

describe("transactional arcade actions", () => {
  it("starts a frozen game, records checked answers and awards once", async () => {
    const { result, read, rerender } = setup();
    await act(async () => {
      expect(await result.current.start("match")).toBe(true);
    });
    expect(result.current.mode).toBe("match");
    const session = read().games.sessions.match!;
    const board = getGameBoard("match", session);
    for (const question of board.questions) {
      await act(async () => {
        expect(
          (
            await result.current.answer(
              "match",
              session.seed,
              question.id,
              question.id,
            )
          )?.correct,
        ).toBe(true);
      });
      rerender();
    }
    expect(read().xp).toBe(5);
    expect(read().reviews).toEqual({});
    await act(async () => {
      expect(
        (
          await result.current.answer(
            "match",
            session.seed,
            board.questions[0].id,
            board.questions[0].id,
          )
        )?.awardedXP,
      ).toBe(0);
    });
    expect(read().xp).toBe(5);
  });
  it("does not open a game when saving was refused", async () => {
    const { result } = setup(false);
    await act(async () => {
      expect(await result.current.start("listen")).toBe(false);
    });
    expect(result.current.mode).toBeNull();
  });
  it("keeps stale-round answers out and gives visible feedback", async () => {
    const { result, read, notify } = setup();
    await act(async () => {
      await result.current.start("match");
    });
    const session = read().games.sessions.match!;
    await act(async () => {
      expect(
        await result.current.answer(
          "match",
          session.seed + 1,
          session.wordIds[0],
          session.wordIds[0],
        ),
      ).toBeNull();
    });
    expect(read().xp).toBe(0);
    expect(notify).toHaveBeenCalled();
  });
  it("starts another board for the same unit and closes without discarding it", async () => {
    const { result, read, rerender } = setup();
    await act(async () => {
      await result.current.start("build", { unitId: "comparisons" });
    });
    const original = read().games.sessions.build!;
    rerender();
    await act(async () => {
      expect(await result.current.restart("build")).toBe(true);
    });
    expect(read().games.sessions.build?.seed).not.toBe(original.seed);
    expect(read().games.sessions.build?.unitId).toBe("comparisons");
    act(() => result.current.close());
    expect(result.current.mode).toBeNull();
    expect(read().games.sessions.build).toBeTruthy();
  });
  it("persists a requested hint and only performs explicit learned-word review", async () => {
    const word = learningUnits[0].words[0];
    const { result, read } = setup(
      true,
      collectPhrase(createInitialProgress(), word.id),
    );
    await act(async () => {
      await result.current.start("match");
    });
    const run = read().games.sessions.match!;
    await act(async () => {
      expect(await result.current.hint("match", run.seed, run.wordIds[0])).toBe(
        true,
      );
    });
    expect(read().games.sessions.match?.results[run.wordIds[0]].hinted).toBe(
      true,
    );
    expect(read().reviews[word.id].interval).toBe(0);
    await act(async () => {
      expect(await result.current.review(word.id, true)).toBe(true);
    });
    expect(read().reviews[word.id].interval).toBe(1);
    expect(read().xp).toBe(5);
  });
  it("does not return an answer receipt after a refused save", async () => {
    const { result, read, update } = setup();
    await act(async () => {
      await result.current.start("match");
    });
    const run = read().games.sessions.match!;
    update.mockResolvedValueOnce(false);
    await act(async () => {
      expect(
        await result.current.answer(
          "match",
          run.seed,
          run.wordIds[0],
          run.wordIds[0],
        ),
      ).toBeNull();
    });
    expect(read().xp).toBe(0);
    expect(result.current.mode).toBe("match");
  });
  it("reports game and review failures without losing the open round", async () => {
    const { result, read, update, notify } = setup();
    await act(async () => {
      await result.current.start("match");
    });
    const run = read().games.sessions.match!;
    const fail = () => {
      throw new Error("保存未完成");
    };
    update.mockImplementationOnce(fail);
    await act(async () => {
      expect(await result.current.hint("match", run.seed, run.wordIds[0])).toBe(
        false,
      );
    });
    update.mockImplementationOnce(fail);
    await act(async () => {
      expect(await result.current.restart("match")).toBe(false);
    });
    update.mockImplementationOnce(fail);
    await act(async () => {
      expect(await result.current.review(run.wordIds[0], true)).toBe(false);
    });
    update.mockImplementationOnce(fail);
    await act(async () => {
      expect(await result.current.start("listen")).toBe(false);
    });
    expect(notify).toHaveBeenCalledTimes(4);
    expect(result.current.mode).toBe("match");
    expect(read().games.sessions.match?.seed).toBe(run.seed);
  });
});
