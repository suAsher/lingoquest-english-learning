import { useState } from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import type { Progress } from "../learning/types";
import { readDaily } from "../vocab/minutes";
import HomeToday from "./HomeToday";
import { readRole } from "./role-choice";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

let latest: Progress;
function Harness() {
  const [progress, setProgress] = useState(createInitialProgress);
  latest = progress;
  return (
    <HomeToday
      progress={progress}
      profileId="p"
      navigate={vi.fn()}
      open={vi.fn()}
      update={async (change) => {
        setProgress(change);
        return true;
      }}
    />
  );
}

it("asks a newcomer two questions, then opens the first practice", async () => {
  render(<Harness />);
  expect(screen.queryByText("更多练习")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /^准备出国/ }));
  fireEvent.click(screen.getByRole("button", { name: "返回上一步" }));
  fireEvent.click(screen.getByRole("button", { name: /^大学生/ }));
  fireEvent.click(screen.getByRole("button", { name: /put off the match/ }));
  await waitFor(() => expect(latest.vocab?.startRank).toBe(1001));
  expect(readRole()?.id).toBe("college");
  expect(readDaily()).toBe(20);
  expect(screen.queryByText("第 2 步，共 2 步")).toBeNull();
});

it("lets someone look around, and change the plan later", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "先随便看看" }));
  expect(screen.queryByText("职场路线")).toBeNull();
  fireEvent.change(screen.getByLabelText(/学习安排/), {
    target: { value: "work" },
  });
  expect(screen.getByText("职场路线")).toBeTruthy();
  expect(readRole()?.id).toBe("work");
});
