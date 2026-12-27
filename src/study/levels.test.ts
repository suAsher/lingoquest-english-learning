import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";
import { addDays } from "../vocab/engine";
import { applyListenEvent } from "../listen/state";
import { STAR_NOTE, weekGoal } from "./levels";
import { places } from "./map";

const at = "2026-12-28T04:00:00.000Z"; // a Monday
const answered = (ok: boolean) => ({ first: { at, ok }, tries: 1 });

function heard(ids: string[]): Progress {
  let listen: Progress["listen"];
  for (const id of ids) {
    listen = applyListenEvent(listen, { type: "open", id }, at);
    listen = applyListenEvent(
      listen,
      { type: "blind", id, plays: 1, answered: 2, correct: 2 },
      at,
    );
  }
  return { ...createInitialProgress(), listen };
}

describe("levels", () => {
  it("gives a star for each separate thing that was done, and never takes one away", () => {
    let progress = heard(["school-1"]);
    const stars = () =>
      places(progress).find((place) => place.id === "school")!.episodes[0]
        .stars;
    expect(stars().count).toBe(0);
    progress = {
      ...progress,
      evidence: {
        items: { "school-1": { b0: answered(true), b1: answered(true) } },
      },
    };
    expect(stars()).toEqual({
      heard: true,
      used: false,
      said: false,
      count: 1,
    });
    progress = {
      ...progress,
      listen: applyListenEvent(
        applyListenEvent(
          progress.listen,
          { type: "pattern", id: "school-1", items: 9, firstTry: 4, self: 1 },
          at,
        ),
        {
          type: "speak",
          id: "school-1",
          answers: 3,
          selfOk: 1,
          keywordHits: 1,
          keywordTotal: 6,
        },
        at,
      ),
    };
    expect(stars().count).toBe(3);
    expect(STAR_NOTE).toContain("自己觉得");
  });

  it("brings a keepsake after three episodes and lists the challenges", () => {
    const place = (ids: string[]) =>
      places(heard(ids)).find((item) => item.id === "school")!;
    expect(place(["school-1", "school-2"]).keepsake).toEqual({
      name: "校徽",
      earned: false,
    });
    expect(place(["school-1", "school-2", "school-3"]).keepsake?.earned).toBe(
      true,
    );
    expect(place([]).checks.map((check) => check.after)).toEqual([5, 10]);
    for (const item of places(createInitialProgress()))
      expect(item.keepsake?.name, item.id).toBeTruthy();
  });

  it("counts days in this week only, without any chain to break", () => {
    const days = ["2026-12-27", "2026-12-28", "2026-12-30"];
    const progress: Progress = {
      ...createInitialProgress(),
      starter: { entries: {}, days },
    };
    const goal = weekGoal(progress, "2026-12-31");
    expect(goal.days).toBe(2);
    expect(goal.text).toBe("这周学了 2 天，目标 4 天");
    expect(goal.dots.map((dot) => dot.done)).toEqual([
      true,
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
    expect(weekGoal(createInitialProgress(), "2026-12-31").text).toContain(
      "哪天都行",
    );
    const full = {
      ...progress,
      starter: {
        entries: {},
        days: [0, 1, 2, 3].map((n) => addDays("2026-12-28", n)),
      },
    };
    expect(weekGoal(full, "2026-12-31").text).toContain("目标达成");
  });
});
