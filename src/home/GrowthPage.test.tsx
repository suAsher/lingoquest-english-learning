// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { applyEvidence, type EvidenceState } from "../learning/evidence";
import type { Progress } from "../learning/types";
import { applyReaderEvent } from "../reader/state";
import { answer, createVocabState, introduce } from "../vocab/engine";
import GrowthPage, { growthStart } from "./GrowthPage";

afterEach(cleanup);

function setup(more: Partial<Progress> = {}) {
  const open = vi.fn();
  const onStart = vi.fn();
  const progress = { ...createInitialProgress(), ...more };
  function Harness() {
    const [place, setPlace] = useState(growthStart);
    return (
      <GrowthPage
        progress={progress}
        place={place}
        setPlace={setPlace}
        open={open}
        onVocab={vi.fn()}
        onStart={onStart}
      />
    );
  }
  render(<Harness />);
  return { open, onStart };
}
const tries = (...list: [id: string, slot: string, ok: boolean][]) =>
  list.reduce<EvidenceState | undefined>(
    (state, [id, slot, ok], i) =>
      applyEvidence(
        state,
        { type: "answer", id, slot, ok },
        new Date(Date.now() - 60_000 + i * 1000).toISOString(),
      ),
    undefined,
  );

describe("GrowthPage", () => {
  it("sends a new learner to the first practice without empty numbers", () => {
    const { onStart } = setup();
    expect(screen.getByText(/先完成一次练习|还没有学习记录/)).toBeTruthy();
    expect(screen.queryByText("已订正的题 ›")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "去今天的练习" }));
    expect(onStart).toHaveBeenCalled();
  });
  it("opens each number, and each record at its own question", () => {
    const { open } = setup({
      evidence: tries(
        ["my-morning", "q0", false],
        ["my-morning", "q0", true],
        ["career-2", "b1", false],
      ),
    });
    fireEvent.click(screen.getByRole("button", { name: /已订正的题/ }));
    expect(screen.getByText(/第一次没答对，已订正/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /我的早晨/ }));
    expect(open).toHaveBeenLastCalledWith({ passage: "my-morning" });
    fireEvent.click(screen.getByRole("button", { name: "← 我的成长" }));
    fireEvent.click(screen.getByRole("button", { name: /^听力/ }));
    fireEvent.click(
      screen.getByRole("button", { name: /和客户谈截止日期.*盲听 · 第 2 题/ }),
    );
    expect(open.mock.lastCall![0].review).toMatchObject({
      id: "career-2",
      kind: "blind",
      index: 1,
    });
  });
  it("lists the words of a stage and starts the suggested correction", async () => {
    const today = localDate();
    const { open } = setup({
      vocab: answer(introduce(createVocabState(), 1, today), 1, true, today),
      reader: applyReaderEvent(undefined, {
        type: "questions",
        id: "my-morning",
        answered: 2,
        correct: 0,
        choices: [0, 0],
      }),
    });
    fireEvent.click(screen.getByRole("button", { name: "去订正" }));
    expect(open).toHaveBeenCalledWith({ passage: "my-morning", retry: true });
    fireEvent.click(screen.getByRole("button", { name: /初步认识/ }));
    expect(await screen.findByText("the")).toBeTruthy();
    expect(screen.getByText(/共 1 个/)).toBeTruthy();
  });
});
