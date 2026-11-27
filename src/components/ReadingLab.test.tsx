import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { LearningUnit } from "../path/types";
import ReadingLab from "./ReadingLab";
import { speak } from "./ui";

vi.mock("./ui", () => ({ speak: vi.fn() }));
const unit = {
  id: "reading-demo",
  day: 15,
  title: "现在与平时",
  theme: "生活",
  goal: "说清时间",
  course: {
    slides: [
      {
        title: "平时",
        body: "用一般现在时说习惯。",
        en: "I walk to work.",
        zh: "我平时步行上班。",
      },
      {
        title: "现在",
        body: "用现在进行时说正在做的事。",
        en: "I am taking the bus.",
        zh: "我现在正在乘公交。",
      },
      { title: "一场雨", en: "It is raining today.", zh: "今天正在下雨。" },
    ],
  },
  speaking: {
    prompt: "介绍你平时的安排和此刻的活动。",
    checklist: ["说出平时", "说出现在"],
  },
  study: {
    title: "A different morning",
    paragraphs: [
      { en: "Nora usually walks to work.", zh: "诺拉平时步行上班。" },
      {
        en: "Today she is taking the bus because it is raining.",
        zh: "今天她正在乘公交，因为下雨了。",
      },
    ],
    grammar: [
      {
        title: "习惯与眼下",
        explanation: "先看时间语境，再选择结构。",
        examples: [
          { en: "She walks every day.", zh: "她每天步行。" },
          { en: "She is taking the bus now.", zh: "她现在正在乘公交。" },
        ],
        contrast: {
          wrong: "She taking the bus.",
          correct: "She is taking the bus.",
          reason: "进行时不能省略 be。",
        },
      },
    ],
    retellCues: ["usual journey", "today's weather", "different choice"],
    transferPrompt: "换成自己的生活，说两句习惯与现在的对比。",
  },
} as unknown as LearningUnit;
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("original reading and retelling lab", () => {
  it("shows bilingual text and grammar contrasts, then hides translations", () => {
    render(<ReadingLab unit={unit} notify={vi.fn()} />);
    expect(screen.getByText("诺拉平时步行上班。")).toBeTruthy();
    expect(screen.getByText("进行时不能省略 be。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "纯英文" }));
    expect(screen.queryByText("诺拉平时步行上班。")).toBeNull();
    expect(screen.getByText("Nora usually walks to work.")).toBeTruthy();
  });
  it("uses cue-only retelling and offers a new personal context without claiming a score", () => {
    render(<ReadingLab unit={unit} notify={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "提示复述" }));
    expect(screen.queryByText("Nora usually walks to work.")).toBeNull();
    expect(screen.getByText("usual journey")).toBeTruthy();
    expect(screen.getByText(unit.study!.transferPrompt)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "朗读全文" })).toBeNull();
    expect(screen.getByText(/复述与自主表达不自动评分/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "双语精读" }));
    expect(screen.getByText("Nora usually walks to work.")).toBeTruthy();
  });
  it("reads a paragraph or whole original text and cancels on suspension and unmount", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    const notify = vi.fn();
    const view = render(<ReadingLab unit={unit} notify={notify} />);
    fireEvent.click(screen.getByRole("button", { name: "朗读第1段" }));
    expect(speak).toHaveBeenLastCalledWith(
      unit.study!.paragraphs[0].en,
      notify,
    );
    fireEvent.click(screen.getByRole("button", { name: "朗读全文" }));
    expect(speak).toHaveBeenLastCalledWith(
      unit.study!.paragraphs.map((p) => p.en).join(" "),
      notify,
    );
    fireEvent.click(screen.getByRole("button", { name: "停止朗读" }));
    expect(cancel).toHaveBeenCalled();
    view.rerender(<ReadingLab unit={unit} notify={notify} suspended />);
    expect(
      (screen.getByRole("button", { name: "朗读全文" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    const count = cancel.mock.calls.length;
    view.unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(count);
  });
  it("adapts an existing foundation short reading and resets mode on unit changes", () => {
    const old = { ...unit, id: "foundation-demo", study: undefined };
    const view = render(<ReadingLab unit={old} notify={vi.fn()} />);
    expect(screen.getByText("It is raining today.")).toBeTruthy();
    expect(screen.getByText("用一般现在时说习惯。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "提示复述" }));
    expect(screen.queryByText("It is raining today.")).toBeNull();
    view.rerender(<ReadingLab unit={unit} notify={vi.fn()} />);
    expect(screen.getByText("Nora usually walks to work.")).toBeTruthy();
  });
  it("stops narration when the document is hidden or a page leaves", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel });
    render(<ReadingLab unit={unit} notify={vi.fn()} />);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    fireEvent(document, new Event("visibilitychange"));
    fireEvent(window, new Event("pagehide"));
    expect(cancel).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
  });
});
