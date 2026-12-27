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
import HomeToday from "./HomeToday";
import { readStart } from "./start-choice";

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

it("asks a newcomer one question, then opens the first practice", async () => {
  render(<Harness />);
  expect(screen.queryByText("更多练习")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /put off the match/ }));
  await waitFor(() => expect(latest.vocab?.startRank).toBe(1001));
  expect(readStart().level?.id).toBe("c");
  expect(screen.queryByText("能看懂到哪一句？")).toBeNull();
});

it("lets someone look around first, with everything in view", () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "先随便看看" }));
  expect(screen.getByText("职场路线")).toBeTruthy();
  expect(readStart()).toEqual({ asked: true, level: null });
});
