import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Growth from "./Growth";
import { createInitialProgress, localDate } from "../learning/engine";

afterEach(cleanup);
it("shows genuine non-XP practice in growth days, the weekly calendar and the first practice badge", () => {
  const initial = createInitialProgress(),
    day = localDate();
  const progress = {
    ...initial,
    adventure: {
      ...initial.adventure,
      daily: { [day]: { waves: ["1:1"], missions: [] } },
    },
  };
  const { container } = render(
    <Growth progress={progress} update={vi.fn()} notify={vi.fn()} />,
  );
  expect(
    screen.getByText("第一颗种子").closest(".badge-card")?.className,
  ).toContain("earned");
  expect(container.querySelectorAll(".week-day.active")).toHaveLength(1);
  expect(
    screen.getByText("累计学习天数").parentElement?.querySelector("strong")
      ?.textContent,
  ).toBe("1");
  expect(
    screen.getByText("当前连续天数").parentElement?.querySelector("strong")
      ?.textContent,
  ).toBe("1");
  expect(progress.history).toEqual({});
  expect(progress.xp).toBe(0);
});
