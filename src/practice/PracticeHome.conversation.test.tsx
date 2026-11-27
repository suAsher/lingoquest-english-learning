import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createInitialProgress } from "../learning/engine";
import { applyPracticeAction, createPracticeState } from "./engine";
import PracticeHome from "./PracticeHome";
afterEach(cleanup);
it("puts the new daily conversation before optional single-sentence exercises", () => {
  const { container } = render(
    <PracticeHome
      progress={createInitialProgress()}
      onStart={vi.fn()}
      onResume={vi.fn()}
      onReview={vi.fn()}
      leading={<section aria-label="口语连聊">连聊入口</section>}
    />,
  );
  const details = container.querySelector<HTMLDetailsElement>(
    ".practice-foundation",
  )!;
  expect(details).not.toBeNull();
  expect(details.open).toBe(false);
  expect(container.textContent!.indexOf("连聊入口")).toBeLessThan(
    container.textContent!.indexOf("单句练习与12个基础单元"),
  );
  fireEvent.click(screen.getByText("单句练习与12个基础单元"));
  expect(details.open).toBe(true);
});
it("keeps an unfinished old session visibly available", () => {
  const initial = createInitialProgress();
  const progress = {
    ...initial,
    practice: applyPracticeAction(createPracticeState(), { type: "start" }),
  };
  const { container } = render(
    <PracticeHome
      progress={progress}
      onStart={vi.fn()}
      onResume={vi.fn()}
      onReview={vi.fn()}
      leading={<section>连聊入口</section>}
    />,
  );
  expect(
    container.querySelector<HTMLDetailsElement>(".practice-foundation")!.open,
  ).toBe(true);
  expect(screen.getByRole("button", { name: "继续今天的练习" })).toBeTruthy();
});
