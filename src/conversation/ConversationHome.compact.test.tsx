import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ConversationHome from "./ConversationHome";
import { conversationScenarios } from "./content";
afterEach(cleanup);
it("keeps the full scene catalogue behind one disclosure and preserves scene actions", () => {
  const start = vi.fn();
  const { container } = render(
    <ConversationHome compact onStart={start} onResume={vi.fn()} />,
  );
  const details = container.querySelector("details")!;
  expect(details).not.toBeNull();
  expect(details.open).toBe(false);
  const summary = screen.getByText(
    `自由选择生活场景（${conversationScenarios.length}个）`,
  );
  fireEvent.click(summary);
  details.open = true;
  for (const scene of conversationScenarios)
    expect(
      screen.getByRole("button", { name: `开始对话：${scene.title}` }),
    ).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", {
      name: `开始对话：${conversationScenarios[0].title}`,
    }),
  );
  expect(start).toHaveBeenCalledWith(conversationScenarios[0].id, "practice");
});
