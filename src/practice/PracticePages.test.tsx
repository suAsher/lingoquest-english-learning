import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import PracticeHome from "./PracticeHome";
import PracticeReview from "./PracticeReview";
import PracticeProgress from "./PracticeProgress";
import { createInitialProgress } from "../learning/engine";
import { applyPracticeAction, createPracticeState } from "./engine";
import { practiceUnits } from "./content";
import type { PracticeAttempt, PracticeReview as Review } from "./types";

afterEach(cleanup);

it("clearly identifies the end of new content instead of presenting unit one as new", () => {
  const p = createInitialProgress(),
    onReview = vi.fn();
  p.practice = {
    ...createPracticeState(),
    completed: Object.fromEntries(
      practiceUnits.map((unit) => [unit.id, "2026-10-30"]),
    ),
  };
  render(
    <PracticeHome
      progress={p}
      onStart={vi.fn()}
      onResume={vi.fn()}
      onReview={onReview}
    />,
  );
  expect(screen.getByText("首批 12 个单元已练过")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "开始今天的练习" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "继续复习与重练" }));
  expect(onReview).toHaveBeenCalled();
});
function exampleAttempt(
  overrides: Partial<PracticeAttempt> = {},
): PracticeAttempt {
  return {
    id: 1,
    sessionId: 1,
    unitId: practiceUnits[0].id,
    contentVersion: 1,
    stepId: practiceUnits[0].challenge[0].id,
    phraseId: practiceUnits[0].challenge[0].phraseId,
    kind: "challenge",
    day: "2026-10-29",
    modality: "speak",
    hints: 0,
    source: "self",
    success: true,
    response: "",
    retained: false,
    ...overrides,
  };
}
function review(overrides: Partial<Review> = {}): Review {
  return {
    key: "speak:example",
    unitId: practiceUnits[0].id,
    phraseId: practiceUnits[0].expressions[0].phraseId,
    modality: "speak",
    due: "2020-01-01",
    lastDay: "2020-01-01",
    streak: 0,
    attempts: 1,
    ...overrides,
  };
}
it("offers one clear full practice and a quick option, with all real units available", () => {
  const p = createInitialProgress(),
    onStart = vi.fn(),
    onResume = vi.fn(),
    onReview = vi.fn();
  render(
    <PracticeHome
      progress={p}
      onStart={onStart}
      onResume={onResume}
      onReview={onReview}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "开始今天的练习" }));
  expect(onStart).toHaveBeenCalledWith(practiceUnits[0].id, "full");
  fireEvent.click(screen.getByRole("button", { name: "先练 2 分钟" }));
  expect(onStart).toHaveBeenCalledWith(undefined, "quick");
  fireEvent.click(screen.getByText(`全部 ${practiceUnits.length} 个训练单元`));
  expect(screen.getAllByRole("button", { name: /^练习：/ })).toHaveLength(12);
  fireEvent.click(
    screen.getByRole("button", { name: `练习：${practiceUnits[11].title}` }),
  );
  expect(onStart).toHaveBeenLastCalledWith(practiceUnits[11].id, "full");
  fireEvent.click(screen.getByRole("button", { name: /把学过的，再用一次/ }));
  expect(onReview).toHaveBeenCalled();
});
it("resumes an unfinished session and protects it from being replaced", () => {
  const p = createInitialProgress();
  p.practice = applyPracticeAction(
    createPracticeState(),
    { type: "start" },
    "2026-10-30",
  );
  const onResume = vi.fn(),
    onStart = vi.fn();
  render(
    <PracticeHome
      progress={p}
      onResume={onResume}
      onStart={onStart}
      onReview={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "继续今天的练习" }));
  expect(onResume).toHaveBeenCalled();
  fireEvent.click(screen.getByText("全部 12 个训练单元"));
  expect(
    (
      screen.getByRole("button", {
        name: `练习：${practiceUnits[1].title}`,
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: `练习：${practiceUnits[0].title}` }),
  );
  expect(onResume).toHaveBeenCalledTimes(2);
  expect(onStart).not.toHaveBeenCalled();
});
it("shows actual due items and the source of recent attempts", () => {
  const p = createInitialProgress();
  p.practice = {
    ...createPracticeState(),
    attempts: [exampleAttempt()],
    reviews: { first: review() },
    completed: { [practiceUnits[0].id]: "2026-10-29" },
  };
  render(
    <PracticeHome
      progress={p}
      onStart={vi.fn()}
      onResume={vi.fn()}
      onReview={vi.fn()}
    />,
  );
  expect(screen.getByText(/1 项表达/)).toBeTruthy();
  expect(screen.getByText(/开口 · 用户自评/)).toBeTruthy();
  expect(screen.getByText("已练过 · 仍可换情境复习")).toBeTruthy();
});

it("starts a due review before introducing the new daily target", () => {
  const p = createInitialProgress(),
    onStart = vi.fn();
  p.practice = {
    ...createPracticeState(),
    reviews: { first: review({ attempts: 0 }) },
  };
  render(
    <PracticeHome
      progress={p}
      onStart={onStart}
      onResume={vi.fn()}
      onReview={vi.fn()}
    />,
  );
  expect(screen.getByText("先温习一项，再练今天的目标。")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始今天的练习" }));
  expect(onStart).toHaveBeenCalledWith(undefined, "review");
});

it("describes writing-only expressions as still waiting for spoken practice", () => {
  const p = createInitialProgress();
  p.practice = {
    ...createPracticeState(),
    reviews: { first: review({ attempts: 0 }) },
  };
  render(<PracticeReview progress={p} onStart={vi.fn()} />);
  expect(screen.getByText("待开口 · 之前用文字练过")).toBeTruthy();
  expect(screen.getByText(/还没有开口记录/)).toBeTruthy();
});
it("keeps comprehension and production review separately selectable", () => {
  const p = createInitialProgress(),
    onStart = vi.fn();
  p.practice = {
    ...createPracticeState(),
    reviews: {
      a: review(),
      b: review({ key: "listen:example", modality: "listen" }),
    },
  };
  render(<PracticeReview progress={p} onStart={onStart} />);
  fireEvent.click(screen.getByRole("button", { name: "主动表达" }));
  expect(screen.queryByText("听音理解")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^复习：/ }));
  expect(onStart).toHaveBeenCalledWith(
    practiceUnits[0].id,
    "review",
    "speak:example",
  );
  fireEvent.click(screen.getByRole("button", { name: "听懂与读懂" }));
  expect(screen.queryByText("开口自评")).toBeNull();
  expect(screen.getByText("听音理解")).toBeTruthy();
});
it("shows due-empty and filter-empty states without inventing a task", () => {
  const p = createInitialProgress(),
    onStart = vi.fn();
  const view = render(<PracticeReview progress={p} onStart={onStart} />);
  expect(screen.getByText("现在没有到期的复习")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "先练 2 分钟" }));
  expect(onStart).toHaveBeenCalledWith(undefined, "quick");
  p.practice = {
    ...createPracticeState(),
    reviews: { a: review({ modality: "write" }) },
  };
  view.rerender(<PracticeReview progress={p} onStart={onStart} />);
  fireEvent.click(screen.getByRole("button", { name: "听懂与读懂" }));
  expect(screen.getByText("这个方向暂时没有到期任务")).toBeTruthy();
});
it("names the next review day and resumes active work before another review", () => {
  const p = createInitialProgress(),
    onStart = vi.fn();
  p.practice = {
    ...applyPracticeAction(
      createPracticeState(),
      { type: "start" },
      "2026-10-30",
    ),
    reviews: { a: review({ due: "2099-01-01" }) },
  };
  render(<PracticeReview progress={p} onStart={onStart} />);
  expect(screen.getByText(/下一批从 2099-01-01/)).toBeTruthy();
  fireEvent.click(
    screen.getAllByRole("button", { name: "继续未完成的练习" })[0],
  );
  expect(onStart).toHaveBeenCalledWith();
});
it("does not migrate historical course activity into a speaking claim", () => {
  const p = createInitialProgress();
  p.completedLessons = ["old-course"];
  render(<PracticeProgress progress={p} />);
  expect(screen.getByText(/另有 1 项历史学习记录/)).toBeTruthy();
  expect(screen.getByText(/新的练习会留下具体记录/)).toBeTruthy();
});
it("shows per-attempt sources, assistance and cross-day evidence", () => {
  const p = createInitialProgress();
  p.practice = {
    ...createPracticeState(),
    attempts: [
      exampleAttempt(),
      exampleAttempt({
        id: 2,
        source: "answer",
        modality: "write",
        hints: 2,
        retained: true,
      }),
      exampleAttempt({
        id: 3,
        source: "unverified",
        success: null,
        modality: "write",
      }),
    ],
  };
  render(<PracticeProgress progress={p} />);
  expect(screen.getByText("开口自评 · 用户自评")).toBeTruthy();
  expect(screen.getByText("文字表达 · 本题核对")).toBeTruthy();
  expect(screen.getByText("文字表达 · 未核实")).toBeTruthy();
  expect(screen.getByText("用过提示")).toBeTruthy();
  expect(screen.getByText("待巩固")).toBeTruthy();
  expect(screen.getByText(/2026-10-29 · 跨日新情境/)).toBeTruthy();
});
