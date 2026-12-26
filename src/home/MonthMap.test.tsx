// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { DEFAULT_PROFILE_ID } from "../learning/storage";
import type { Progress } from "../learning/types";
import { applyFocus } from "../study/causes";
import {
  answerChallenge,
  applyChallenge,
  challengeTasks,
} from "../study/challenge";
import { addDays, createVocabState } from "../vocab/engine";
import GrowthPage, { growthStart, type GrowthPlace } from "./GrowthPage";
import HomeToday from "./HomeToday";

afterEach(() => {
  cleanup();
  localStorage.clear();
});
const today = localDate();
const ago = (days: number) =>
  new Date(`${addDays(today, -days)}T12:00:00`).toISOString();
const button = (name: string | RegExp) => screen.findByRole("button", { name });

function setup(more: Partial<Progress>, view: "today" | GrowthPlace["list"]) {
  let latest: Progress = { ...createInitialProgress(), ...more };
  const open = vi.fn();
  function Harness() {
    const [progress, setProgress] = useState(latest);
    const [place, setPlace] = useState<GrowthPlace>({
      ...growthStart,
      list: view === "today" ? null : view,
    });
    const shared = {
      progress,
      profileId: DEFAULT_PROFILE_ID,
      open,
      update: async (change: (latest: Progress) => Progress) => {
        latest = change(latest);
        setProgress(latest);
        return true;
      },
    };
    return view === "today" ? (
      <HomeToday {...shared} navigate={vi.fn()} />
    ) : (
      <GrowthPage
        {...shared}
        place={place}
        setPlace={setPlace}
        onVocab={vi.fn()}
        onStart={vi.fn()}
      />
    );
  }
  render(<Harness />);
  return { open, saved: () => latest };
}
const challenge = applyChallenge(
  undefined,
  answerChallenge(challengeTasks[0], challengeTasks[0].sample).event,
  ago(31),
);

it("chooses the monthly set once and opens each part on its own page", async () => {
  const { open, saved } = setup({ challenge }, "month");
  fireEvent.click(await button("选好这个月的三项"));
  expect(await screen.findByText("听力、阅读、表达待做")).toBeTruthy();
  expect(saved().month?.items[1].day).toBe(today);
  fireEvent.click(await button("去听"));
  expect(open).toHaveBeenCalledWith({
    episode: saved().month!.items[1].listen,
  });
  fireEvent.click(await button("去写"));
  expect(
    await screen.findByRole("heading", { name: "邀请同事参加电话会议" }),
  ).toBeTruthy();
});

it("walks the map into a place and back", async () => {
  const { open } = setup({}, "map");
  expect(screen.getByText("职场路线纪念章")).toBeTruthy();
  fireEvent.click(await button(/一个人的旅行.*听过 0\/14/));
  fireEvent.click(await button("从第一集开始"));
  expect(open).toHaveBeenCalledWith({ episode: "trip-1" });
  fireEvent.click(await button("← 漫游地图"));
  expect(screen.getByRole("list", { name: "地点" })).toBeTruthy();
});

it("suggests one question for a repeated mistake, which can be changed, put off or switched off", async () => {
  const mistakes = ["work-1:p1", "city-2:p4"].reduce(
    (state, key, i) =>
      applyFocus(state, { type: "mistake", key, cause: "number" }, ago(i + 1)),
    undefined as Progress["focus"],
  );
  const log = (days: number) => ({
    [addDays(today, -days)]: { n: 1, r: 0, c: 0 },
  });
  const { open, saved } = setup(
    {
      focus: mistakes,
      vocab: { ...createVocabState(), log: { ...log(1), ...log(2) } },
    },
    "today",
  );
  expect(screen.getByText(/2 道题把数量弄错了/)).toBeTruthy();
  fireEvent.click(await button("去练这一题"));
  const first = open.mock.calls[0][0];
  fireEvent.click(await button("换一个"));
  fireEvent.click(await button("去练这一题"));
  expect(open.mock.calls[1][0]).not.toEqual(first);
  fireEvent.click(await button("稍后"));
  await vi.waitFor(() => expect(saved().focus?.later?.number).toBe(today));
  // The weekly task takes the place until tomorrow.
  expect(await button("去试试")).toBeTruthy();
});

it("keeps both choices in the preferences, and the fox can be hidden", async () => {
  const { saved } = setup({ challenge }, null);
  fireEvent.click(screen.getByRole("checkbox", { name: /按错题推荐练习/ }));
  await vi.waitFor(() => expect(saved().focus?.off).toBe(true));
  cleanup();
  setup({ challenge }, "today");
  expect(screen.getByText(/五项都说对了/)).toBeTruthy();
  fireEvent.click(await button("不再显示狐狸的话"));
  expect(screen.queryByText(/五项都说对了/)).toBeNull();
  cleanup();
  setup({ challenge }, null);
  const fox = screen.getByRole<HTMLInputElement>("checkbox", {
    name: /狐狸的话/,
  });
  expect(fox.checked).toBe(false);
  fireEvent.click(fox);
  expect(fox.checked).toBe(true);
});
