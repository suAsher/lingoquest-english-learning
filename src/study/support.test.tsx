import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";
import { parseProgressData } from "../learning/validation";
import { createVocabState } from "../vocab/engine";
import {
  SupportSwitch,
  getSupport,
  parseStudyPrefs,
  recommendedSupport,
  setSupport,
} from "./support";

afterEach(cleanup);

const placedAt = (startRank: number): Progress => ({
  ...createInitialProgress(),
  vocab: {
    ...createVocabState(),
    startRank,
    placements: [
      {
        at: "2026-12-01T00:00:00.000Z",
        heard: 500,
        seen: 1200,
        listening: { answered: 4, correct: 2 },
        sentences: { answered: 6, correct: 4 },
        startRank,
      },
    ],
  },
});

describe("support mode", () => {
  it("follows the level test until the learner chooses", () => {
    expect(getSupport(createInitialProgress())).toBe("zh");
    expect(recommendedSupport(placedAt(301))).toBe("zh");
    expect(recommendedSupport(placedAt(1001))).toBe("en");
    expect(getSupport(setSupport(placedAt(1001), "zh"))).toBe("zh");
  });

  it("is saved with progress and rejects unknown values", () => {
    const progress = setSupport(createInitialProgress(), "en");
    expect(
      parseProgressData(JSON.parse(JSON.stringify(progress))).prefs,
    ).toEqual({
      support: "en",
    });
    expect("prefs" in parseProgressData(createInitialProgress())).toBe(false);
    expect(() => parseStudyPrefs({ support: "fr" })).toThrow();
    expect(() => parseStudyPrefs(null)).toThrow();
  });

  it("lets the learner switch and says when the choice was automatic", () => {
    const onChange = vi.fn();
    render(<SupportSwitch progress={placedAt(1001)} onChange={onChange} />);
    expect(
      screen
        .getByRole("button", { name: "英文为主" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByText(/按定级结果自动选择/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "中文辅助" }));
    expect(onChange).toHaveBeenCalledWith("zh");
  });
});
