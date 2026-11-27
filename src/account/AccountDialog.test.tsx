import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AccountDialog } from "./AccountDialog";
afterEach(cleanup);
it("focuses the first control, traps keyboard focus, restores focus on close", () => {
  const prior = document.createElement("button");
  document.body.append(prior);
  prior.focus();
  const cancel = vi.fn();
  const view = render(
    <AccountDialog label="保护记录" onClose={cancel}>
      <button>首个</button>
      <button>末个</button>
    </AccountDialog>,
  );
  const first = screen.getByRole("button", { name: "首个" }),
    last = screen.getByRole("button", { name: "末个" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(last);
  fireEvent.keyDown(last, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(first, { key: "Escape" });
  expect(cancel).toHaveBeenCalled();
  view.unmount();
  expect(document.activeElement).toBe(prior);
  prior.remove();
});
