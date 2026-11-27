import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import CoachHome from "./CoachHome";
import ExpressionLibrary from "./ExpressionLibrary";
import { getCoachLibrary, getDailyPlan } from "./engine";
import { createInitialProgress } from "../learning/engine";
vi.mock("./engine", () => ({
  MAX_COACH_EVIDENCE: 720,
  getDailyPlan: vi.fn(),
  getCoachLibrary: vi.fn(),
  createCoachState: () => ({}),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.useRealTimers();
});
const plan = {
  minutes: 10,
  day: "2026-11-06",
  complete: false,
  reviewTarget: 1,
  conversationTarget: 1,
  reviewDone: 0,
  conversationDone: 0,
  review: {
    expressionId: "request",
    reason: "昨天用过提示，今天换个地方再试。",
  },
  conversation: { scenarioId: "cafe", reason: "试着把请求连成一段交流。" },
  resumeReview: false,
  resumeConversation: false,
};
const props = () => ({
  progress: createInitialProgress(),
  onMinutes: vi.fn().mockResolvedValue(true),
  onStartExpression: vi.fn(),
  onResumeExpression: vi.fn(),
  onStartConversation: vi.fn(),
  onResumeConversation: vi.fn(),
  onLibrary: vi.fn(),
});
it("leads with one actionable review, explains its reason and shows actual daily work", () => {
  vi.mocked(getDailyPlan).mockReturnValue(plan as never);
  const p = props();
  render(<CoachHome {...p} />);
  expect(screen.getByText(plan.review.reason)).toBeTruthy();
  expect(screen.getByText("表达 0 / 1 · 对话 0 / 1")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "开始今天的表达" }));
  expect(p.onStartExpression).toHaveBeenCalledWith("request");
  fireEvent.click(screen.getByRole("button", { name: "查看我的表达库" }));
  expect(p.onLibrary).toHaveBeenCalledOnce();
});
it("resumes existing work and stops prescribing work when the daily target is complete", () => {
  const p = props();
  vi.mocked(getDailyPlan).mockReturnValue({
    ...plan,
    resumeConversation: true,
  } as never);
  const view = render(<CoachHome {...p} />);
  fireEvent.click(screen.getByRole("button", { name: "继续上次的对话" }));
  expect(p.onResumeConversation).toHaveBeenCalledOnce();
  vi.mocked(getDailyPlan).mockReturnValue({
    ...plan,
    complete: true,
    reviewDone: 1,
    conversationDone: 1,
  } as never);
  view.rerender(<CoachHome {...p} />);
  expect(screen.getByText("今天的安排完成了。")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "开始今天的表达" })).toBeNull();
});
it("starts conversation after review and exposes minutes save failure without claiming success", async () => {
  vi.mocked(getDailyPlan).mockReturnValue({
    ...plan,
    review: null,
    reviewDone: 1,
  } as never);
  const p = props();
  p.onMinutes.mockResolvedValueOnce(false);
  render(<CoachHome {...p} />);
  fireEvent.click(screen.getByRole("button", { name: "开始今天的对话" }));
  expect(p.onStartConversation).toHaveBeenCalledWith("cafe");
  fireEvent.click(screen.getByRole("button", { name: "2 分钟" }));
  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain("时长还没保存"),
  );
  expect(p.onMinutes).toHaveBeenCalledWith(2);
  expect(
    screen
      .getByRole("button", { name: "10 分钟" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});
it("offers review resume and handles rejected preference saves", async () => {
  vi.mocked(getDailyPlan).mockReturnValue({
    ...plan,
    resumeReview: true,
  } as never);
  const p = props();
  p.onMinutes.mockRejectedValueOnce(new Error("storage"));
  render(<CoachHome {...p} />);
  fireEvent.click(screen.getByRole("button", { name: "继续上次的表达" }));
  expect(p.onResumeExpression).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "20 分钟" }));
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
});
it("library preserves evidence sources and distinguishes unseen from independent responses", () => {
  vi.mocked(getCoachLibrary).mockReturnValue([
    {
      id: "request",
      title: "礼貌提出请求",
      pattern: "Could you …?",
      meaning: "请求帮助",
      example: "Could you help me?",
      stage: "helped",
      dueDay: "2026-11-06",
      interval: 1,
      lastDay: "2026-11-05",
      attempts: 2,
      helped: 2,
      independent: 0,
      speaking: 1,
      textChecks: 1,
      selfChecks: 1,
      transcribed: 0,
      contexts: ["cafe"],
    },
    {
      id: "clarify",
      title: "请对方再说一遍",
      pattern: "Could you repeat that?",
      meaning: "请求重复",
      example: "Could you repeat that?",
      stage: "unseen",
      dueDay: null,
      interval: 0,
      lastDay: null,
      attempts: 0,
      helped: 0,
      independent: 0,
      speaking: 0,
      textChecks: 0,
      selfChecks: 0,
      transcribed: 0,
      contexts: [],
    },
  ] as never);
  const start = vi.fn();
  render(
    <ExpressionLibrary
      progress={createInitialProgress()}
      onStart={start}
      onResume={vi.fn()}
    />,
  );
  expect(screen.getByText("借助提示回应过")).toBeTruthy();
  expect(screen.getByText("还没留下练习记录")).toBeTruthy();
  expect(screen.getByText(/自查 1 次 · 文字 1 次 · 转写 0 次/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: "练习表达：礼貌提出请求" }),
  );
  expect(start).toHaveBeenCalledWith("request");
  expect(screen.queryByText(/已掌握/)).toBeNull();
});
it("library offers resume without starting a second expression", () => {
  vi.mocked(getCoachLibrary).mockReturnValue([]);
  const p = createInitialProgress();
  p.coach = {
    minutes: 10,
    sequence: 1,
    active: {
      id: 1,
      expressionId: "request",
      taskId: "request-1",
      day: "2026-11-06",
      completedDay: null,
      modality: "speak",
      draft: "",
      hints: 0,
      retries: 0,
      feedback: null,
      complete: false,
    },
    history: [],
    evidence: [],
    practiceDays: [],
  };
  const resume = vi.fn();
  render(
    <ExpressionLibrary progress={p} onStart={vi.fn()} onResume={resume} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "继续未完成的表达" }));
  expect(resume).toHaveBeenCalledOnce();
});
it("puts due expressions before future reviews in the library", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-06T12:00:00"));
  const common = {
    pattern: "Could you …?",
    meaning: "请求",
    example: "Could you help me?",
    stage: "helped",
    interval: 1,
    lastDay: "2026-11-05",
    attempts: 1,
    helped: 1,
    independent: 0,
    speaking: 1,
    textChecks: 0,
    selfChecks: 1,
    transcribed: 0,
    contexts: ["cafe"],
  };
  vi.mocked(getCoachLibrary).mockReturnValue([
    { ...common, id: "request", title: "稍后复习", dueDay: "2026-11-10" },
    { ...common, id: "clarify", title: "今天复习", dueDay: "2026-11-06" },
  ] as never);
  render(
    <ExpressionLibrary
      progress={createInitialProgress()}
      onStart={vi.fn()}
      onResume={vi.fn()}
    />,
  );
  expect(screen.getAllByRole("article")[0].textContent).toContain("今天复习");
  vi.useRealTimers();
});
