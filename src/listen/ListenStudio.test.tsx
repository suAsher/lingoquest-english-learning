import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HomeToday, { activeDays } from "../home/HomeToday";
import { createInitialProgress, localDate } from "../learning/engine";
import type { Progress } from "../learning/types";
import { parseProgressData } from "../learning/validation";
import { episodeId, listenCatalog } from "./catalog";
import { loadStory } from "./stories";
import ListenStudio from "./ListenStudio";
import {
  applyListenEvent,
  doneCount,
  nextEpisodeId,
  parseListenState,
} from "./state";

vi.mock("./player", () => ({
  playLines: vi.fn(async () => true),
  stopListening: vi.fn(),
}));
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

let latest: Progress;
function Harness() {
  const [progress, setProgress] = useState(createInitialProgress);
  latest = progress;
  return (
    <ListenStudio
      progress={progress}
      notify={() => {}}
      update={async (change) => {
        setProgress((previous) => (latest = change(previous)));
        return true;
      }}
    />
  );
}
afterEach(cleanup);

describe("listening content", () => {
  it("ships five storylines of eight episodes with keyed answers that match the text", async () => {
    expect(listenCatalog.map((story) => story.id)).toEqual([
      "work",
      "city",
      "trip",
      "campus",
      "friends",
    ]);
    for (const item of listenCatalog) {
      const story = await loadStory(item.id);
      expect(story.episodes).toHaveLength(8);
      expect(item.episodes.map((episode) => episode.lines)).toEqual(
        story.episodes.map((episode) => episode.lines.length),
      );
      const ids = new Set(story.characters.map((character) => character.id));
      for (const episode of story.episodes) {
        expect(episode.lines.every((line) => ids.has(line.who))).toBe(true);
        for (const question of episode.questions)
          expect(question.options[question.answer]).toBeTruthy();
        for (const item of episode.dictation)
          for (const blank of item.blanks)
            expect(
              episode.lines[item.line].en.split(new RegExp(`\\b${blank}\\b`)),
              `${story.id}-${episode.n} ${blank}`,
            ).toHaveLength(2);
      }
    }
  });
});

describe("listening state", () => {
  const first = episodeId("work", 1);

  it("keeps only the first blind attempt and round-trips through the validators", () => {
    let state = applyListenEvent(undefined, { type: "open", id: first });
    state = applyListenEvent(state, {
      type: "blind",
      id: first,
      plays: 2,
      answered: 2,
      correct: 1,
    });
    state = applyListenEvent(state, {
      type: "blind",
      id: first,
      plays: 1,
      answered: 2,
      correct: 2,
    });
    state = applyListenEvent(state, { type: "aid", id: first, aid: "reveal" });
    state = applyListenEvent(state, {
      type: "dictation",
      id: first,
      total: 3,
      firstTry: 2,
      shown: 1,
    });
    state = applyListenEvent(state, {
      type: "done",
      id: first,
      day: "2026-12-01",
    });
    expect(state.episodes[first]).toMatchObject({
      blind: { plays: 2, answered: 2, correct: 1 },
      reveals: 1,
      dictation: { total: 3, firstTry: 2, shown: 1 },
      done: "2026-12-01",
      step: "summary",
    });
    expect(parseListenState(JSON.parse(JSON.stringify(state)))).toEqual(state);
    const progress = { ...createInitialProgress(), listen: state };
    expect(
      parseProgressData(JSON.parse(JSON.stringify(progress))).listen,
    ).toEqual(state);
    expect(doneCount(state, "work")).toBe(1);
    expect(doneCount(state, "trip")).toBe(0);
  });

  it("continues an unfinished episode, then the next one in the same storyline", () => {
    expect(nextEpisodeId(undefined)).toBe(first);
    const trip = episodeId("trip", 1);
    let state = applyListenEvent(
      undefined,
      { type: "open", id: trip },
      "2026-12-01T01:00:00.000Z",
    );
    expect(nextEpisodeId(state)).toBe(trip);
    state = applyListenEvent(
      state,
      { type: "done", id: trip, day: "2026-12-01" },
      "2026-12-01T02:00:00.000Z",
    );
    expect(nextEpisodeId(state)).toBe(episodeId("trip", 2));
  });

  it("drops unknown episodes and rejects impossible records", () => {
    expect(
      applyListenEvent(undefined, { type: "open", id: "nope-1" }).episodes,
    ).toEqual({});
    const state = applyListenEvent(undefined, { type: "open", id: first });
    const forged = JSON.parse(JSON.stringify(state));
    forged.episodes[first].blind = { plays: 1, answered: 1, correct: 2 };
    expect(() => parseListenState(forged)).toThrow();
    expect(
      Object.keys(
        parseListenState({
          episodes: { "retired-9": { bad: true }, ...state.episodes },
        }).episodes,
      ),
    ).toEqual([first]);
  });
});

describe("ListenStudio", () => {
  it("walks an episode: blind listening, study, dictation, shadowing, summary", async () => {
    const story = await loadStory("work");
    const episode = story.episodes[0];
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /下一集 · 新工作/ }));
    expect(
      await screen.findByRole("heading", { name: episode.titleZh }),
    ).toBeTruthy();

    // Questions stay locked until the dialogue has been played once.
    expect(screen.getByRole("button", { name: "核对答案" })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "播放整段" }));
    const groups = screen.getAllByRole("group");
    episode.questions.forEach((question, index) => {
      const fieldset = groups.find((group) =>
        group.textContent?.includes(question.promptZh),
      )!;
      fireEvent.click(
        within(fieldset).getByLabelText(
          index === 0 ? question.options[question.answer] : "没听懂",
        ),
      );
    });
    fireEvent.click(screen.getByRole("button", { name: "核对答案" }));
    const id = episodeId("work", 1);
    expect(latest.listen!.episodes[id].blind).toEqual({
      plays: 1,
      answered: 2,
      correct: 1,
    });

    fireEvent.click(screen.getByRole("button", { name: "进入精听" }));
    expect(screen.queryByText(episode.lines[0].en)).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "看文字" })[0]);
    expect(
      document.querySelector(".listen-lines p[lang=en]")!.textContent,
    ).toBe(episode.lines[0].en);
    expect(latest.listen!.episodes[id].reveals).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "去听写" }));
    for (const [index, item] of episode.dictation.entries()) {
      if (index === 0) {
        item.blanks.forEach((blank, blankIndex) =>
          fireEvent.change(screen.getByLabelText(`第 ${blankIndex + 1} 个空`), {
            target: { value: blank.toUpperCase() },
          }),
        );
        fireEvent.click(screen.getByRole("button", { name: "检查" }));
      } else fireEvent.click(screen.getByRole("button", { name: "看答案" }));
      fireEvent.click(screen.getByRole("button", { name: /下一句|去跟读/ }));
    }
    expect(latest.listen!.episodes[id].dictation).toEqual({
      total: 3,
      firstTry: 1,
      shown: 2,
    });

    expect(screen.getByText(/登录后可以用跟读校验/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "看小结" }));
    expect(screen.getByText(episode.patterns[0].en)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "完成这一集" }));
    expect(latest.listen!.episodes[id].done).toBe(localDate());
    expect(screen.getByRole("button", { name: "下一集" })).toBeTruthy();
  });
});

describe("HomeToday", () => {
  it("lists the three steps in order and starts with the first unfinished one", () => {
    const navigate = vi.fn();
    render(
      <HomeToday progress={createInitialProgress()} navigate={navigate} />,
    );
    const steps = within(screen.getByRole("list", { name: "今天的三步" }));
    expect(
      steps.getAllByRole("button").map((button) => button.textContent),
    ).toEqual([
      expect.stringContaining("核心词汇"),
      expect.stringContaining("听力剧集"),
      expect.stringContaining("分级朗读"),
    ]);
    fireEvent.click(screen.getByRole("button", { name: /从这里开始/ }));
    expect(navigate).toHaveBeenCalledWith("vocab");
    fireEvent.click(screen.getByRole("button", { name: /短视频/ }));
    expect(navigate).toHaveBeenCalledWith("feed");
  });

  it("counts a finished episode as today's listening and as an active day", () => {
    const today = localDate();
    const listen = applyListenEvent(undefined, {
      type: "done",
      id: episodeId("work", 1),
      day: today,
    });
    const progress = { ...createInitialProgress(), listen };
    render(<HomeToday progress={progress} navigate={() => {}} />);
    expect(screen.getByText("今天已听完一集")).toBeTruthy();
    expect(activeDays(progress).has(today)).toBe(true);
    expect(screen.getByText("最近七天学了 1 天")).toBeTruthy();
  });
});
