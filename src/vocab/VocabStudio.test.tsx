import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import data from "./data/words.json";
import { addDays, createVocabState } from "./engine";
import { loadPlacementDraft } from "./placement-model";
import type { VocabState, VocabTuple } from "./types";
import VocabStudio from "./VocabStudio";

vi.mock("./audio", () => ({
  playWord: vi.fn(),
  playExample: vi.fn(),
  playPlacementLine: vi.fn(),
  stopVocabAudio: vi.fn(),
}));

const words = data as unknown as VocabTuple[];
const zhOf = (word: string) => words.find((item) => item[0] === word)![2];
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

let latest: Progress;
function Harness({
  vocab,
  prefs,
  ...options
}: {
  vocab?: VocabState;
  prefs?: Progress["prefs"];
  onListen?: () => void;
  startPractice?: boolean;
  startPlacement?: boolean;
  accountId?: string;
}) {
  const [progress, setProgress] = useState<Progress>(() => ({
    ...createInitialProgress(),
    ...(vocab ? { vocab } : {}),
    ...(prefs ? { prefs } : {}),
  }));
  latest = progress;
  return (
    <VocabStudio
      {...options}
      progress={progress}
      notify={() => {}}
      update={async (change) => {
        setProgress((previous) => (latest = change(previous)));
        return true;
      }}
    />
  );
}
const placed: VocabState = {
  ...createVocabState(),
  placements: [
    {
      at: "2026-11-30T00:00:00.000Z",
      heard: 100,
      seen: 300,
      listening: { answered: 4, correct: 1 },
      sentences: { answered: 6, correct: 2 },
      startRank: 1,
    },
  ],
};

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

/** Works through whatever card is on screen; `miss` answers that word wrong once. */
function playThrough(miss?: string) {
  let missed = false;
  for (let guard = 0; guard < 80; guard++) {
    if (screen.queryByText("这一组完成了")) return;
    const learn = screen.queryByRole("button", { name: "学这个词" });
    if (learn) {
      fireEvent.click(learn);
      continue;
    }
    const heading = document.querySelector(".vocab-card h2[lang=en]");
    if (!heading) {
      // A missed grammar word comes back as a blank in its own example.
      const text = document.querySelector(".vocab-example p")!.textContent!;
      const tuple = words.find(
        (item) =>
          text.includes("＿＿＿") &&
          item[3].replace(new RegExp(`\\b${item[4]}\\b`), "＿＿＿") === text,
      )!;
      fireEvent.click(
        screen.getByRole("button", { name: tuple[4].toLowerCase() }),
      );
      fireEvent.click(screen.getByRole("button", { name: /下一个/ }));
      continue;
    }
    const word = heading.textContent!;
    if (word === miss && !missed) {
      missed = true;
      fireEvent.click(screen.getByRole("button", { name: "不认识" }));
    } else fireEvent.click(screen.getByRole("button", { name: zhOf(word) }));
    fireEvent.click(screen.getByRole("button", { name: /下一个/ }));
  }
  throw new Error("session did not finish");
}

describe("VocabStudio", () => {
  it("asks for the level test first, then runs a session of new words", async () => {
    render(<Harness />);
    expect(await screen.findByText("先花 8 分钟定级")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "5 个" }));
    fireEvent.click(screen.getByRole("button", { name: "开始（5 项）" }));
    expect(screen.getByRole("heading", { name: "the" })).toBeTruthy();
    playThrough();

    const today = localDate();
    const vocab = latest.vocab!;
    expect(Object.keys(vocab.cards)).toEqual(["1", "2", "3", "4", "5"]);
    expect(vocab.cards[1]).toEqual({ s: 1, d: addDays(today, 1), l: 0 });
    expect(vocab.log[today]).toEqual({ n: 5, r: 5, c: 5 });
    fireEvent.click(screen.getByRole("button", { name: "好的" }));
    expect(
      screen.getByRole("button", { name: "今天的份量已完成，再学 5 个" }),
    ).toBeTruthy();
  });

  it("brings a missed word back without scoring it twice", async () => {
    render(<Harness vocab={placed} />);
    fireEvent.click(await screen.findByRole("button", { name: "5 个" }));
    fireEvent.click(screen.getByRole("button", { name: "开始（5 项）" }));
    playThrough("and");
    const today = localDate();
    expect(latest.vocab!.log[today]).toEqual({ n: 5, r: 5, c: 4 });
    expect(latest.vocab!.cards[3]).toEqual({
      s: 1,
      d: addDays(today, 1),
      l: 1,
    });
  });

  it("skips a known word and schedules one later check", async () => {
    render(<Harness vocab={placed} />);
    fireEvent.click(await screen.findByRole("button", { name: "5 个" }));
    fireEvent.click(screen.getByRole("button", { name: "开始（5 项）" }));
    fireEvent.click(screen.getByRole("button", { name: "我已经会了" }));
    expect(latest.vocab!.cards[1]).toEqual({
      s: 6,
      d: addDays(localDate(), 14),
      l: 0,
      pending: true,
    });
    // Its place goes to the sixth word, so five are still learnt today.
    expect(screen.getByRole("heading", { name: "a" })).toBeTruthy();
    playThrough("be");
    expect(screen.getByText("4/5")).toBeTruthy();
    expect(screen.getByText("1/1")).toBeTruthy();
    expect(screen.getByText(/明天复习 5 个词/)).toBeTruthy();
    expect(screen.getByText("be")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "好的" }));
    expect(
      screen.getByRole("button", { name: "今天的份量已完成，再学 5 个" }),
    ).toBeTruthy();
    expect(screen.getByText("待验证")).toBeTruthy();
    expect(screen.getByText(/稳定 0 · 学习中 5 · 待验证 1/)).toBeTruthy();
  });

  it("opens a session directly, shows explicit feedback, and leads to listening", async () => {
    const listen = vi.fn();
    render(<Harness startPractice onListen={listen} />);
    await screen.findByRole("button", { name: "学这个词" });
    for (let i = 0; i < 10; i++)
      fireEvent.click(screen.getByRole("button", { name: "学这个词" }));
    fireEvent.click(screen.getByRole("button", { name: "不认识" }));
    expect(screen.getByText(/这题还没掌握/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /下一个/ }));
    playThrough();
    fireEvent.click(screen.getByRole("button", { name: "去练听力" }));
    expect(listen).toHaveBeenCalledOnce();
  });

  it("resumes a paused test after a reload without exposing answers to another profile", async () => {
    const first = render(<Harness startPlacement accountId="A" />);
    fireEvent.click(await screen.findByRole("button", { name: "开始" }));
    fireEvent.click(screen.getByRole("button", { name: "没听出来" }));
    fireEvent.click(screen.getByRole("button", { name: "暂停测试" }));
    fireEvent.click(screen.getByRole("button", { name: "稍后继续" }));
    expect(loadPlacementDraft("A")).toMatchObject({ sound: [null], index: 1 });
    expect(loadPlacementDraft("B")).toBeNull();
    first.unmount();
    window.sessionStorage.clear();
    render(<Harness accountId="A" />);
    fireEvent.click(await screen.findByRole("button", { name: "继续定级" }));
    expect(screen.getByText("第 2 / 58 题")).toBeTruthy();
  });

  it("puts listening off in a test already under way", async () => {
    render(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "开始定级" }));
    fireEvent.click(screen.getByRole("button", { name: "开始" }));
    fireEvent.click(screen.getByRole("button", { name: "没听出来" }));
    fireEvent.click(
      screen.getByRole("button", { name: "现在不方便听，先做文字题" }),
    );
    expect(screen.getByText("第 1 / 30 题")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /不方便听/ })).toBeNull();
    for (let i = 0; i < 24; i++)
      fireEvent.click(screen.getByRole("button", { name: "不认识" }));
    for (let i = 0; i < 6; i++)
      fireEvent.click(screen.getByRole("button", { name: "不会，跳过" }));
    expect(screen.getByText(/听力还没有测/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "现在接着测听力 · 27 题" }),
    );
    expect(screen.getByText("第 32 / 58 题")).toBeTruthy();
  });

  it("runs the level test and starts new words where sight knowledge ends", async () => {
    render(<Harness />);
    fireEvent.click(await screen.findByRole("button", { name: "开始定级" }));
    fireEvent.click(screen.getByRole("button", { name: "开始" }));
    for (let i = 0; i < 24; i++)
      fireEvent.click(screen.getByRole("button", { name: "没听出来" }));
    for (let i = 0; i < 24; i++) {
      const word = document.querySelector(
        ".vocab-card h2[lang=en]",
      )!.textContent!;
      fireEvent.click(screen.getByRole("button", { name: zhOf(word) }));
    }
    for (let i = 0; i < 4; i++)
      fireEvent.click(screen.getByRole("button", { name: "没听懂" }));
    // First sentence built correctly, the rest skipped.
    for (const token of ["My", "name", "is", "Lin"])
      fireEvent.click(screen.getByRole("button", { name: token }));
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    for (let i = 0; i < 5; i++)
      fireEvent.click(screen.getByRole("button", { name: "不会，跳过" }));

    expect(screen.getByText(/看得懂的词比听得出的多约 2800/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "按这个结果开始" }));
    await screen.findByRole("button", { name: "学这个词" });
    expect(loadPlacementDraft()).toBeNull();
    const result = latest.vocab!.placements[0];
    expect(result).toMatchObject({
      heard: 0,
      seen: 2800,
      startRank: 2001,
      listening: { answered: 4, correct: 0 },
      sentences: { answered: 6, correct: 1 },
    });
    expect(latest.vocab!.startRank).toBe(2001);
    expect(screen.queryByText("先花 8 分钟定级")).toBeNull();
  });

  it("tests reading first without sound and keeps the listening half for later", async () => {
    render(<Harness startPlacement />);
    fireEvent.click(await screen.findByRole("button", { name: "先做文字题" }));
    expect(screen.getByText("第 1 / 30 题")).toBeTruthy();
    for (let i = 0; i < 24; i++)
      fireEvent.click(screen.getByRole("button", { name: "不认识" }));
    for (let i = 0; i < 6; i++)
      fireEvent.click(screen.getByRole("button", { name: "不会，跳过" }));
    expect(screen.getByText(/听力还没有测/)).toBeTruthy();
    expect(screen.queryByText("听一段话")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "按这个结果开始" }));
    await screen.findByRole("button", { name: "学这个词" });
    expect(latest.vocab!.placements[0].listening).toEqual({
      answered: 0,
      correct: 0,
    });
    expect(loadPlacementDraft()).toMatchObject({ phase: "sound", audio: true });
    cleanup();
    render(<Harness vocab={latest.vocab} />);
    fireEvent.click(await screen.findByRole("button", { name: "开始补测" }));
    expect(screen.getByText("第 31 / 58 题")).toBeTruthy();
    expect(screen.getByRole("button", { name: "没听出来" })).toBeTruthy();
  });

  it("shows a grammar word in its sentence and retries it as a blank", async () => {
    render(<Harness vocab={placed} startPractice />);
    fireEvent.click(await screen.findByRole("button", { name: "学这个词" }));
    while (screen.queryByRole("button", { name: "我已经会了" }))
      fireEvent.click(screen.getByRole("button", { name: "我已经会了" }));
    const example = document.querySelector(".vocab-example")!;
    expect(example.querySelector("strong")!.textContent!.toLowerCase()).toBe(
      "the",
    );
    fireEvent.click(screen.getByRole("button", { name: "不认识" }));
    fireEvent.click(screen.getByRole("button", { name: "记住了，下一个" }));
    expect(screen.getByLabelText("听句填词").textContent).toContain("＿＿＿");
    expect(screen.getByRole("button", { name: "the" })).toBeTruthy();
  });

  it("turns a later review into listening and arranging the example sentence", async () => {
    const today = localDate();
    // Rank 1 at stage 5 -> (1 + 5) % 3 === 0 -> "build".
    const vocab: VocabState = {
      ...placed,
      cards: { 1: { s: 5, d: today, l: 0 } },
      log: { [today]: { n: 10, r: 0, c: 0 } },
    };
    render(<Harness vocab={vocab} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "开始（1 项）" }),
    );
    expect(screen.getByLabelText("听句排词")).toBeTruthy();
    for (const token of ["Please", "close", "the", "door"])
      fireEvent.click(screen.getByRole("button", { name: token }));
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(screen.getByText("请关上门。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下一个" }));
    expect(latest.vocab!.cards[1]).toEqual({
      s: 6,
      d: addDays(today, 30),
      l: 0,
    });
  });

  it("uses English definitions instead of Chinese glosses in English-first mode", async () => {
    const the = words[0];
    render(<Harness vocab={placed} prefs={{ support: "en" }} />);
    fireEvent.click(await screen.findByRole("button", { name: "5 个" }));
    fireEvent.click(screen.getByRole("button", { name: "开始（5 项）" }));
    // Intro: the definition is shown; Chinese only after asking for it.
    expect(screen.getByText(the[6])).toBeTruthy();
    expect(screen.queryByText(the[2])).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "看中文" }));
    expect(screen.getByText(the[2])).toBeTruthy();
    for (let i = 0; i < 5; i++)
      fireEvent.click(screen.getByRole("button", { name: "学这个词" }));
    // The first check offers English definitions as options.
    expect(screen.getByRole("button", { name: the[6] })).toBeTruthy();
    expect(screen.queryByRole("button", { name: the[2] })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: the[6] }));
    expect(latest.vocab!.cards[1].s).toBe(1);
  });

  it("browses and stars words", async () => {
    render(<Harness vocab={placed} />);
    fireEvent.change(await screen.findByLabelText("查词"), {
      target: { value: "tomorr" },
    });
    expect(screen.getByText("tomorrow")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "把 tomorrow 加入生词本" }),
    );
    expect(latest.vocab!.book).toHaveLength(1);
    expect(latest.vocab!.bookDue?.[latest.vocab!.book[0]]).toBe(
      addDays(localDate(), 1),
    );
    fireEvent.click(screen.getByRole("button", { name: "生词本 · 1" }));
    expect(screen.getByText("tomorrow")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "把 tomorrow 移出生词本" }),
    );
    expect(latest.vocab!.bookDue).toBeUndefined();
  });
});
