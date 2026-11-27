import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import VocabularyCollection from "./VocabularyCollection";
import { completeLesson, createInitialProgress } from "../learning/engine";
import { collectPhrase } from "../learning/experience";

afterEach(cleanup);
const learned = () =>
  collectPhrase(
    completeLesson(createInitialProgress(), "hello", 4, 4),
    "expr-coffee",
  );
describe("visible vocabulary evidence", () => {
  it("counts only collected application cards and labels self-report honestly", () => {
    render(<VocabularyCollection progress={learned()} notify={vi.fn()} />);
    expect(screen.getByLabelText("词句学习记录")).toBeTruthy();
    expect(screen.getByText("单词卡（去重）")).toBeTruthy();
    expect(screen.getByText("连续自评记住")).toBeTruthy();
    expect(document.querySelectorAll(".word-card")).toHaveLength(5);
    expect(screen.getByText(/不是完整词汇量测试/)).toBeTruthy();
  });
  it("searches learned meaning and examples and filters words separately from expressions", () => {
    render(<VocabularyCollection progress={learned()} notify={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("搜索已收集词句"), {
      target: { value: "咖啡" },
    });
    expect(document.querySelectorAll(".word-card")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "单词" }));
    expect(document.querySelectorAll(".word-card")).toHaveLength(0);
    expect(screen.getByText("没有匹配的已收集词句。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "表达" }));
    expect(document.querySelectorAll(".word-card")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("搜索已收集词句"), {
      target: { value: "" },
    });
    fireEvent.click(screen.getByRole("button", { name: "全部" }));
    expect(document.querySelectorAll(".word-card")).toHaveLength(5);
  });
});
