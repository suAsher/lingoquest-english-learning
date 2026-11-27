import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialDefense } from "../defense/defaults";
import DefenseEntry from "./DefenseEntry";

afterEach(cleanup);
it("offers the strategic game and shows real saved campaign progress", () => {
  const onOpen = vi.fn();
  render(
    <DefenseEntry
      state={{ ...createInitialDefense(), cleared: [1, 2] }}
      onOpen={onOpen}
    />,
  );
  expect(screen.getByText("已守住 2 / 8 座灯塔")).toBeTruthy();
  expect(screen.getByText(/三选一道具/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "进入星语守城" }));
  expect(onOpen).toHaveBeenCalledOnce();
});
it("offers an optional short entry on the daily route", () => {
  render(
    <DefenseEntry state={createInitialDefense()} onOpen={vi.fn()} compact />,
  );
  expect(screen.getByText(/想玩一局真正的策略游戏/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "进入星语守城" })).toBeTruthy();
});
