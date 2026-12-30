// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialProgress, localDate } from "../learning/engine";
import { DEFAULT_PROFILE_ID } from "../learning/storage";
import type { Progress } from "../learning/types";
import {
  answerChallenge,
  applyChallenge,
  challengeTasks,
  type ChallengeState,
} from "../study/challenge";
import { addDays, createVocabState } from "../vocab/engine";
import ChallengePage from "./ChallengePage";
import HomeToday from "./HomeToday";
import WeekPage from "./WeekPage";

afterEach(() => {
  cleanup();
  localStorage.clear();
});
const [a, b] = challengeTasks;
const ago = (days: number) =>
  new Date(`${addDays(localDate(), -days)}T12:00:00`).toISOString();
const answered = (
  text: string,
  days: number,
  item = a,
  state?: ChallengeState,
) => applyChallenge(state, answerChallenge(item, text).event, ago(days));

function setup(challenge?: ChallengeState, saves = true) {
  let latest: Progress = { ...createInitialProgress(), challenge };
  const update = vi.fn();
  function Harness() {
    const [progress, setProgress] = useState(latest);
    return (
      <ChallengePage
        progress={progress}
        profileId={DEFAULT_PROFILE_ID}
        back={vi.fn()}
        update={async (change) => {
          update();
          if (!saves) return false;
          latest = change(latest);
          setProgress(latest);
          return true;
        }}
      />
    );
  }
  render(<Harness />);
  return { saved: () => latest.challenge, update };
}
const write = (text: string) => {
  fireEvent.change(screen.getByLabelText("我的消息"), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole("button", { name: "提交" }));
};

describe("ChallengePage", () => {
  it("shows only the task first, and a correction leaves the first result", async () => {
    const { saved } = setup();
    expect(screen.getByText(a.prompt)).toBeTruthy();
    expect(screen.queryByText(a.sample)).toBeNull();
    write("Could you join the call on Monday?");
    expect(await screen.findByText(/日期不对/)).toBeTruthy();
    expect(screen.getByText(/要改：\s*日期/)).toBeTruthy();
    expect(screen.getByText(a.sample)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "改一改再提交" }));
    write("Could you join the call on Tuesday?");
    expect(await screen.findByText("说对了")).toBeTruthy();
    expect(saved()?.items[a.id]).toMatchObject({
      first: { verdict: "conflict", miss: ["day"] },
      last: { verdict: "pass" },
      tries: 2,
    });
    expect(localStorage.length).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "完成" }));
    expect(screen.getByText(/下一题 .*开放/)).toBeTruthy();
  });

  it("explains the cost of a hint before showing it", async () => {
    const { saved } = setup();
    fireEvent.click(screen.getByRole("button", { name: "给我提示" }));
    expect(screen.queryByText(/I was wondering/)).toBeNull();
    expect(saved()).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "仍然看提示" }));
    expect(await screen.findByText(/I was wondering/)).toBeTruthy();
    write(a.sample);
    expect(await screen.findByText(/看了提示，五项都说对了/)).toBeTruthy();
    expect(saved()?.items[a.id].first?.hint).toBe(true);
  });

  it("keeps the text when saving fails", async () => {
    setup(undefined, false);
    write(a.sample);
    expect(await screen.findByText(/没有保存成功/)).toBeTruthy();
    expect(
      (screen.getByLabelText("我的消息") as HTMLTextAreaElement).value,
    ).toBe(a.sample);
  });

  it("puts the two attempts side by side", async () => {
    setup(answered("Could you join the call on Monday?", 10));
    write(b.sample);
    expect(
      await screen.findByText("上次日期有误，这次五项都说对了。"),
    ).toBeTruthy();
    expect(screen.getByText("最近两次 · 相隔 10 天")).toBeTruthy();
  });

  it("offers a done task again without calling it new", () => {
    const { update } = setup(answered("Could you join the call on Monday?", 1));
    expect(screen.queryByLabelText("我的消息")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /去订正/ }));
    expect(screen.getByText(/再练一次 · 不改变第一次的结果/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "给我提示" }));
    expect(screen.getByText(/I was wondering/)).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });
});

describe("the weekly task on Today", () => {
  it("appears after an earlier day of practice and can be passed on", async () => {
    const open = vi.fn();
    let latest: Progress = {
      ...createInitialProgress(),
      vocab: {
        ...createVocabState(),
        log: { [addDays(localDate(), -3)]: { n: 1, r: 0, c: 0 } },
      },
    };
    function Harness() {
      const [progress, setProgress] = useState(latest);
      return (
        <HomeToday
          progress={progress}
          profileId={DEFAULT_PROFILE_ID}
          navigate={vi.fn()}
          open={open}
          update={async (change) => {
            latest = change(latest);
            setProgress(latest);
            return true;
          }}
        />
      );
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "去试试" }));
    expect(open).toHaveBeenCalledWith({ challenge: true });
    fireEvent.click(screen.getByRole("button", { name: "这周先不做" }));
    await vi.waitFor(() =>
      expect(screen.queryByRole("button", { name: "去试试" })).toBeNull(),
    );
  });
});

describe("WeekPage", () => {
  it("starts with the week that has something in it", () => {
    const onChallenge = vi.fn();
    render(
      <WeekPage
        progress={{
          ...createInitialProgress(),
          challenge: answered(a.sample, 0),
        }}
        back={vi.fn()}
        openItem={vi.fn()}
        onChallenge={vi.fn()}
        onResults={onChallenge}
        onRoute={vi.fn()}
        onNext={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "本周练了 1 天。" }),
    ).toBeTruthy();
    expect(screen.getByText(a.prompt)).toBeTruthy();
    expect(screen.getByText("还没有可对照的新题。")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /看每次的结果/ }));
    expect(onChallenge).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "上周" }));
    expect(screen.getByRole("heading", { name: /重新开始/ })).toBeTruthy();
  });
});
