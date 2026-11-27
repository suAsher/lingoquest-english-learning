import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import LearningRoadmap from "./LearningRoadmap";
import type { Progress } from "../learning/types";

vi.mock("../learning/graded-curriculum", () => ({
  getStageStats: (_progress: Progress, stageId: string) => ({
    completedUnits: stageId === "foundation" ? 2 : 0,
    totalUnits: stageId === "foundation" ? 14 : 6,
    checkpointDone: stageId === "foundation",
  }),
}));
afterEach(cleanup);
describe("honest available course roadmap", () => {
  it("marks all three real stages available while exams remain planned", () => {
    render(<LearningRoadmap />);
    expect(screen.getAllByText("已开放")).toHaveLength(3);
    expect(screen.getByRole("heading", { name: "句子进阶" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "连贯沟通" })).toBeTruthy();
    expect(screen.getByText("规划中")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /模考/ })).toBeNull();
    expect(screen.getByText(/不代表.*考试分数/)).toBeTruthy();
  });
  it("shows completed units and the distinct stage self-check when progress is supplied", () => {
    render(
      <LearningRoadmap progress={{ experience: {} } as unknown as Progress} />,
    );
    expect(screen.getByText("2 / 14 单元 · 自测已完成")).toBeTruthy();
    expect(screen.getAllByText("0 / 6 单元 · 自测待完成")).toHaveLength(2);
  });
});
