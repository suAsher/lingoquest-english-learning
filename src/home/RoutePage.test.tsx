// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { DEFAULT_PROFILE_ID } from "../learning/storage";
import type { Progress } from "../learning/types";
import { routeParts, type RouteState } from "../study/route";
import GrowthPage, { growthStart } from "./GrowthPage";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function setup(route?: RouteState) {
  let latest: Progress = { ...createInitialProgress(), route };
  const open = vi.fn();
  function Harness() {
    const [progress, setProgress] = useState(latest);
    const [place, setPlace] = useState({
      ...growthStart,
      list: "route" as const,
    } as typeof growthStart);
    return (
      <GrowthPage
        progress={progress}
        profileId={DEFAULT_PROFILE_ID}
        update={async (change) => {
          latest = change(latest);
          setProgress(latest);
          return true;
        }}
        place={place}
        setPlace={setPlace}
        open={open}
        onVocab={vi.fn()}
        onStart={vi.fn()}
      />
    );
  }
  render(<Harness />);
  return { open, saved: () => latest.route };
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });

it("starts with the first task, asks once for more, and leaves the verdict to the learner", async () => {
  const { open, saved } = setup();
  fireEvent.click(button("从第一次开始：第一天"));
  fireEvent.click(button(/先听.*第一天/));
  expect(open).toHaveBeenCalledWith({ episode: "work-1" });
  fireEvent.change(screen.getByLabelText("我的回答"), {
    target: { value: "Hi, I'm Wei." },
  });
  fireEvent.click(button("提交"));
  expect(screen.getByText(/还差 1 句/)).toBeTruthy();
  expect(saved()?.items["first-day"]?.first).toBeUndefined();
  fireEvent.click(button("提交"));
  fireEvent.click(await screen.findByRole("button", { name: "都说到了" }));
  await vi.waitFor(() => expect(saved()?.items["first-day"].self).toBe(true));
  expect(localStorage.length).toBe(0);
  fireEvent.click(button("下一次：认识同事"));
  expect(screen.getByRole("heading", { name: "认识同事" })).toBeTruthy();
  fireEvent.click(button("先跳过这一次"));
  expect(await screen.findByRole("heading", { name: "团队会议" })).toBeTruthy();
  fireEvent.click(button("← 职场路线"));
  expect(screen.getByText(/已完成 1 \/ 7/)).toBeTruthy();
  expect(screen.getByText("先跳过了，还没做")).toBeTruthy();
});

it("gives each part of the last task its own feedback", async () => {
  const { saved } = setup();
  fireEvent.click(button(/综合挑战/));
  const write = (texts: string[]) => {
    texts.forEach((value, i) =>
      fireEvent.change(screen.getByLabelText(routeParts[i].label), {
        target: { value },
      }),
    );
    fireEvent.click(button("提交"));
  };
  write([
    routeParts[0].sample,
    "We could launch on June 13.",
    routeParts[2].sample,
  ]);
  expect(await screen.findByText(/说清了 2 \/ 3 项/)).toBeTruthy();
  expect(screen.getByText(/要改：\s*提出日期/)).toBeTruthy();
  fireEvent.click(button("改一改再提交"));
  write(routeParts.map((part) => part.sample));
  expect(await screen.findByText(/说清了 3 \/ 3 项/)).toBeTruthy();
  expect(saved()?.items.final.first?.parts).toEqual([
    "pass",
    "conflict",
    "pass",
  ]);
});
