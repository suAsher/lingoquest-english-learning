import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ApiCall } from "../account/api";
import { createInitialProgress } from "../learning/engine";
import { isRemembered, standingOf } from "../learning/evidence";
import type { Progress } from "../learning/types";
import type { PronunciationResult } from "../pronunciation/types";
import { findPassage } from "./content";
import ReaderStudio from "./ReaderStudio";
import { tokenize } from "./text";

vi.mock("../conversation/SpeechDraft", () => ({
  default: ({ onConfirm }: { onConfirm: (value: string) => void }) => (
    <button onClick={() => onConfirm("I get up at six every morning")}>
      测试转写
    </button>
  ),
}));

vi.mock("../pronunciation/PronunciationPractice", () => ({
  default: ({
    referenceText,
    onResult,
  }: {
    referenceText: string;
    onResult: (result: PronunciationResult) => void;
  }) => (
    <button
      onClick={() =>
        onResult({
          id: "r",
          provider: "local",
          locale: "en-US",
          referenceText,
          recognizedText: "",
          kind: "sentence",
          status: "assessed",
          scores: {
            accuracy: null,
            fluency: null,
            completeness: null,
            pronunciation: null,
          },
          comparison: { status: "review", method: "phoneme-comparison-v1" },
          words: tokenize(referenceText).map((token, index) => ({
            word: token.text,
            accuracy: null,
            phonemes: [],
            errorType:
              index === 1
                ? "Mispronunciation"
                : index === 2
                  ? "Omission"
                  : "None",
            comparison: {
              status: index === 1 || index === 2 ? "review" : "matched",
              expected: ["a"],
              heard: index === 2 ? [] : ["a"],
            },
          })),
        })
      }
    >
      测试校验
    </button>
  ),
}));

let latest: Progress;
function Harness({ api, from }: { api?: ApiCall; from?: Progress }) {
  const [progress, setProgress] = useState(
    () => from ?? createInitialProgress(),
  );
  latest = progress;
  return (
    <ReaderStudio
      progress={progress}
      api={api}
      notify={() => {}}
      update={async (change) => {
        setProgress((previous) => (latest = change(previous)));
        return true;
      }}
    />
  );
}

afterEach(cleanup);
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

const word = (text: string) =>
  [...document.querySelectorAll<HTMLElement>(".reader-text .reader-word")].find(
    (element) => element.textContent === text,
  )!;

async function openMorningAndReachCheck() {
  fireEvent.click(screen.getByRole("button", { name: /我的早晨/ }));
  expect(await screen.findByText("half past six")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始精读" }));

  // Sense groups are on by default and can be turned off.
  expect(document.querySelectorAll(".reader-bar").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText("意群断句"));
  expect(document.querySelectorAll(".reader-bar")).toHaveLength(0);

  fireEvent.click(word("umbrella"));
  expect(screen.getByLabelText("释义").textContent).toContain("雨伞");
  fireEvent.click(word("window"));
  // Not in the passage glossary: the meaning comes from the 2,809-word core list.
  expect(await screen.findByText("窗户；窗口")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "显示第 1 句中文" }));
  expect(screen.getByText("我每天早上六点半起床。")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "读懂了，做 2 道题" }));
  fireEvent.click(screen.getByLabelText("七点四十五分"));
  fireEvent.click(screen.getByLabelText("打车去车站"));
  fireEvent.click(screen.getByRole("button", { name: "核对答案" }));
  fireEvent.click(screen.getByRole("button", { name: "开始朗读校验" }));
}

describe("ReaderStudio", () => {
  it("goes on with questions being done again, before any old answer shows", async () => {
    localStorage.clear();
    const { unmount } = render(<Harness />);
    await openMorningAndReachCheck();
    fireEvent.click(screen.getByRole("button", { name: /理解/ }));
    fireEvent.click(screen.getByRole("button", { name: "重做理解题" }));
    fireEvent.click(screen.getByLabelText("七点四十五分"));
    const from = latest;
    unmount();
    const again = render(<Harness from={from} />);
    fireEvent.click(screen.getByRole("button", { name: /^我的早晨/ }));
    expect(screen.getByText(/上次重做到一半/)).toBeTruthy();
    expect(
      (screen.getByLabelText("七点四十五分") as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.queryByText(/选对了/)).toBeNull();
    // Looking at the results throws nothing away.
    fireEvent.click(screen.getByRole("button", { name: "看上次的结果" }));
    again.unmount();
    const third = render(<Harness from={latest} />);
    fireEvent.click(screen.getByRole("button", { name: /^我的早晨/ }));
    expect(screen.getByText(/上次重做到一半/)).toBeTruthy();
    // Only starting again does.
    fireEvent.click(
      screen.getByRole("button", { name: "清掉选过的，重新开始" }),
    );
    third.unmount();
    render(<Harness from={latest} />);
    fireEvent.click(screen.getByRole("button", { name: /^我的早晨/ }));
    expect(screen.queryByText(/上次重做到一半/)).toBeNull();
  });
  it("lets a guest read with aids and self-check by transcript", async () => {
    render(<Harness />);
    await openMorningAndReachCheck();

    expect(screen.getByText(/登录后可以使用跟读校验/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "测试转写" }));
    // "half past" is missing from the transcript; "six" still lines up.
    expect(word("half").className).toContain("mark-text-missing");

    fireEvent.click(screen.getByRole("button", { name: /完成，看小结/ }));
    expect(await screen.findByText(/识别文字对照（不判断读音）/)).toBeTruthy();
    expect(screen.queryByText("读音匹配")).toBeNull();

    const entry = latest.reader!.passages["my-morning"];
    expect(entry.step).toBe("summary");
    expect(entry.translations).toBe(1);
    expect(entry.lookups).toBe(2);
    expect(entry.questions).toEqual({ answered: 2, correct: 1 });
    expect(entry.checks).toHaveLength(1);
    expect(entry.checks[0]).toMatchObject({
      source: "transcript",
      segments: 1,
      matched: 0,
    });
  });

  it("corrects only the wrong question and keeps the first result", async () => {
    render(<Harness />);
    await openMorningAndReachCheck();
    fireEvent.click(
      screen.getByRole("button", { name: "现在不方便开口，保存精读小结" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "只练错题 · 1 题" }),
    );
    const shown = [...document.querySelectorAll("fieldset")].filter(
      (item) => !item.hidden,
    );
    expect(shown).toHaveLength(1);
    const passage = findPassage("my-morning")!;
    const before = latest.reader!.passages["my-morning"].choices!;
    const wrong = passage.questions.findIndex((q, i) => before[i] !== q.answer);
    expect(shown[0].textContent).toContain(passage.questions[wrong].promptZh);
    // Looking the answer up in the text keeps practising that one question.
    fireEvent.click(screen.getByRole("button", { name: /精读$/ }));
    fireEvent.click(screen.getByRole("button", { name: "回到错题 · 1 题" }));
    expect(
      [...document.querySelectorAll("fieldset")].filter((item) => !item.hidden),
    ).toHaveLength(1);
    fireEvent.click(
      screen.getByLabelText(
        passage.questions[wrong].options[passage.questions[wrong].answer],
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "核对答案" }));
    const { q0, q1 } = latest.evidence!.items["my-morning"];
    const [fixed, untouched] = wrong ? [q1, q0] : [q0, q1];
    expect([fixed.first?.ok, fixed.last?.ok, fixed.tries]).toEqual([
      false,
      true,
      2,
    ]);
    expect([untouched.first?.ok, untouched.tries]).toEqual([true, 1]);
    fireEvent.click(await screen.findByRole("button", { name: "看小结" }));
    expect(screen.queryByRole("button", { name: /只练错题/ })).toBeNull();
    expect(screen.getByText(/首次 1\/2/)).toBeTruthy();
    expect(latest.reader!.passages["my-morning"]).toMatchObject({
      questions: { answered: 2, correct: 2 },
      firstQuestions: { answered: 2, correct: 1 },
      pendingAloud: true,
    });
  });

  it("marks the sound check result on the passage for a signed-in learner", async () => {
    render(<Harness api={vi.fn() as unknown as ApiCall} />);
    await openMorningAndReachCheck();

    fireEvent.click(screen.getByRole("button", { name: "测试校验" }));
    const words = document
      .querySelectorAll(".reader-sentence")[0]
      .querySelectorAll(".reader-word");
    expect(words[0].className).toContain("mark-matched");
    expect(words[1].getAttribute("title")).toBe("可能读错");
    expect(words[2].getAttribute("title")).toBe("可能漏读");

    fireEvent.click(screen.getByRole("button", { name: /完成，看小结/ }));
    expect(await screen.findByText(/跟读校验（音素对比）/)).toBeTruthy();
    expect(document.querySelector(".reader-flagged")!.textContent).toContain(
      "get",
    );
    expect(latest.reader!.passages["my-morning"].checks[0]).toMatchObject({
      source: "phoneme",
      segments: 1,
      review: 1,
      omitted: 1,
    });
  });

  it("offers to continue the last unfinished passage", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /新同事/ }));
    fireEvent.click(await screen.findByRole("button", { name: "开始精读" }));
    fireEvent.click(screen.getByRole("button", { name: "← 返回文章列表" }));
    expect(
      screen.getByRole("button", { name: /继续读《新同事》/ }),
    ).toBeTruthy();
  });
});

it("can finish comprehension in quiet mode and come back for a real reading check", async () => {
  render(<Harness />);
  await openMorningAndReachCheck();
  fireEvent.click(screen.getByRole("button", { name: /现在不方便开口/ }));
  expect((await screen.findByLabelText("精读小结")).textContent).toContain(
    "答对 1/2",
  );
  expect(latest.reader?.passages["my-morning"].checks).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "朗读练习，可选" }));
  fireEvent.click(screen.getByRole("button", { name: "测试转写" }));
  fireEvent.click(screen.getByRole("button", { name: /完成，看小结/ }));
  expect(await screen.findByText(/识别文字对照（不判断读音）/)).toBeTruthy();
  expect(latest.reader?.passages["my-morning"].pendingAloud).toBeFalsy();
});

describe("a text opened again two days later", () => {
  const ID = "my-morning";
  const { questions } = findPassage(ID)!;
  const at = (day: number, hour: number) =>
    new Date(2026, 11, day, hour).toISOString();
  const done = (): Progress => ({
    ...createInitialProgress(),
    reader: {
      passages: {
        [ID]: {
          openedAt: at(29, 9),
          lastAt: at(29, 9),
          step: "summary",
          translations: 0,
          lookups: 0,
          questions: { answered: 2, correct: 0 },
          choices: questions.map(({ answer }) => (answer + 1) % 3),
          checks: [],
          quietDays: ["2026-12-29"],
          pendingAloud: true,
          selfSmooth: null,
        },
      },
    },
    evidence: {
      items: {
        [ID]: {
          q0: { first: { at: at(29, 9), ok: false }, tries: 1 },
          q1: { first: { at: at(29, 9), ok: false }, tries: 1 },
        },
      },
    },
  });
  const answerAll = () => {
    for (const { options, answer } of questions)
      fireEvent.click(screen.getByLabelText(options[answer]));
    fireEvent.click(screen.getByRole("button", { name: "核对答案" }));
  };
  const openIt = async () => {
    render(<Harness from={done()} />);
    fireEvent.click(screen.getByRole("button", { name: /我的早晨/ }));
    return screen.findByLabelText("精读小结");
  };

  it("keeps the answers covered, and doing it without them is remembering", async () => {
    const summary = await openIt();
    expect(summary.textContent).not.toContain(questions[0].whyZh);
    fireEvent.click(
      screen.getByRole("button", { name: "不看答案，重做理解题" }),
    );
    answerAll();
    expect(isRemembered(latest.evidence!.items[ID].q0)).toBe(true);
  });

  it("does not take copying for remembering", async () => {
    const summary = await openIt();
    fireEvent.click(screen.getByRole("button", { name: "看答案和解析" }));
    expect(summary.textContent).toContain(questions[0].whyZh);
    fireEvent.click(screen.getByRole("button", { name: "2 精读" }));
    fireEvent.click(screen.getByRole("button", { name: /读懂了，做/ }));
    fireEvent.click(screen.getByRole("button", { name: "重做理解题" }));
    answerAll();
    const { q0 } = latest.evidence!.items[ID];
    expect(isRemembered(q0)).toBe(false);
    expect(standingOf(q0)).toBe("copied");
  });
});
