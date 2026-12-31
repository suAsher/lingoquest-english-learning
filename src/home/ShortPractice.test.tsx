// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { DEFAULT_PROFILE_ID } from "../learning/storage";
import type { Progress } from "../learning/types";
import { loadStory } from "../listen/stories";
import { studyToday } from "../study/today";
import { addDays, createVocabState, introduce } from "../vocab/engine";
import { loadWords } from "../vocab/words";
import HomeToday from "./HomeToday";

// Past the first question; Welcome has its own test.
beforeEach(() => localStorage.setItem("lingoquest.start", "skip"));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

function setup(more: Partial<Progress> = {}, saves = () => true) {
  let latest: Progress = { ...createInitialProgress(), ...more };
  function Harness() {
    const [progress, setProgress] = useState(latest);
    return (
      <HomeToday
        progress={progress}
        profileId={DEFAULT_PROFILE_ID}
        navigate={vi.fn()}
        open={vi.fn()}
        update={async (change) => {
          if (!saves()) return false;
          latest = change(latest);
          setProgress(latest);
          return true;
        }}
      />
    );
  }
  render(<Harness />);
  return { saved: () => latest };
}
const button = (name: string | RegExp) => screen.findByRole("button", { name });
const patterns = async (id: string) =>
  (await loadStory(id)).episodes[0].patterns;

it("does two steps without a due word and leaves the three parts of the day alone", async () => {
  const { saved } = setup();
  const [pattern] = await patterns("work");
  fireEvent.click(await button(/只练 3 分钟.*看懂 1 句话/));
  fireEvent.click(await button(pattern.examples[0].zh));
  expect(await screen.findByText("答对了。")).toBeTruthy();

  // Leaving here and coming back goes on with the second step.
  fireEvent.click(await button("← 回到今天"));
  fireEvent.click(await button(/只练 3 分钟.*还差写 1 句话/));
  fireEvent.change(await screen.findByLabelText("我写的句子"), {
    target: { value: pattern.examples[1].en },
  });
  fireEvent.click(await button("核对"));
  fireEvent.click(await button("完成短练"));
  expect(await screen.findByText("短练已完成")).toBeTruthy();
  expect(screen.getByText(/0 \/ 3/)).toBeTruthy();
  expect(saved().evidence?.items["work-1"].p1.first?.ok).toBe(true);
  expect(saved().listen).toBeUndefined();
  expect(studyToday(saved(), localDate(), 10).finished).toBe(0);
  expect(JSON.stringify(localStorage)).not.toContain(pattern.examples[1].en);

  fireEvent.click(await button("再来一组"));
  const next = (await patterns("work"))[1];
  expect(await button(next.examples[0].zh)).toBeTruthy();
});

it("reviews a due word once and records a skipped sentence as shown", async () => {
  const vocab = introduce(createVocabState(), 9, localDate());
  const { saved } = setup({ vocab });
  const word = (await loadWords())[8];
  fireEvent.click(await button(/只练 3 分钟.*复习 1 个词/));
  fireEvent.click(await button(word.zh));
  await screen.findByText("答对了。");
  expect(saved().vocab?.cards[9].s).toBe(1);
  expect(saved().vocab?.log[localDate()].r).toBe(1);
  fireEvent.click(await button("下一步：写一句话"));
  fireEvent.click(await button("写不出来，看参考"));
  await button("完成短练");
  expect(saved().evidence?.items["work-1"].p1.first).toMatchObject({
    ok: false,
    aids: ["answer"],
  });
});

it("stays on the question when saving fails, and lets the learner judge other wording", async () => {
  let ok = false;
  const vocab = introduce(createVocabState(), 9, localDate());
  const { saved } = setup({ vocab }, () => ok);
  const word = (await loadWords())[8];
  fireEvent.click(await button(/只练 3 分钟/));
  fireEvent.click(await button(word.zh));
  expect(await screen.findByText(/没有保存成功/)).toBeTruthy();
  expect(screen.queryByText("答对了。")).toBeNull();
  ok = true;
  fireEvent.click(await button(word.zh));
  fireEvent.click(await button("下一步：写一句话"));
  fireEvent.change(await screen.findByLabelText("我写的句子"), {
    target: { value: "Let me show you the way there myself." },
  });
  fireEvent.click(await button("核对"));
  fireEvent.click(await button("还要再练"));
  await screen.findByText("这句明天再独立写一次");
  expect(saved().listen?.episodes["work-1"].reviews).toMatchObject([
    { kind: "pattern", index: 1, due: addDays(localDate(), 1) },
  ]);
  expect(saved().evidence?.items["work-1"].p1.first).toMatchObject({
    ok: null,
    self: false,
  });
});
