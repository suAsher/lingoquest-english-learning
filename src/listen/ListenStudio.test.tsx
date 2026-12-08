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
import { checkId, episodeId, listenCatalog } from "./catalog";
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
vi.mock("../conversation/SpeechDraft", () => ({ default: () => null }));
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;

let latest: Progress;
function Harness({ prefs }: { prefs?: Progress["prefs"] }) {
  const [progress, setProgress] = useState<Progress>(() => ({
    ...createInitialProgress(),
    ...(prefs ? { prefs } : {}),
  }));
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
  it("ships nine storylines with keyed answers that match the text", async () => {
    expect(listenCatalog.map((story) => story.id)).toEqual([
      "work",
      "city",
      "trip",
      "campus",
      "friends",
      "health",
      "community",
      "career",
      "ideas",
    ]);
    for (const item of listenCatalog) {
      const story = await loadStory(item.id);
      // The first five storylines have 14 episodes; the newer, harder ones have 10.
      const size = story.episodes.length;
      expect([10, 14]).toContain(size);
      expect(item.episodes.map((episode) => episode.lines)).toEqual(
        story.episodes.map((episode) => episode.lines.length),
      );
      expect(item.checks.map((check) => check.after)).toEqual(
        size === 14 ? [4, 8, 14] : [5, 10],
      );
      expect(story.extras!.episodes).toHaveLength(size);
      // Every question and situation has an English version for English-first study.
      for (const episode of story.episodes) {
        expect(episode.sceneEn).toBeTruthy();
        for (const question of episode.questions)
          expect(question.optionsEn).toHaveLength(3);
      }
      for (const extra of story.extras!.episodes)
        for (const drill of extra.patterns)
          for (const situation of drill.situations)
            expect(situation.en).toBeTruthy();
      for (const check of story.extras!.checks)
        for (const question of check.questions) expect(question.answer).toBe(0);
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
      fireEvent.click(screen.getByRole("button", { name: /下一句|去练句型/ }));
    }
    expect(latest.listen!.episodes[id].dictation).toEqual({
      total: 3,
      firstTry: 1,
      shown: 2,
    });

    // Pattern drills: arrange, say it with other words, use it in a situation.
    const extra = story.extras!.episodes[0];
    const answerWith = (text: string) => {
      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: text },
      });
      fireEvent.click(screen.getByRole("button", { name: "核对" }));
    };
    episode.patterns.forEach((pattern, index) => {
      fireEvent.click(screen.getByRole("button", { name: "排不出来" }));
      fireEvent.click(screen.getByRole("button", { name: "下一项" }));
      answerWith(pattern.examples[1].en);
      expect(screen.getByText("和参考说法一致。")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "下一项" }));
      // A wrong pattern on the last situation is reported, not accepted.
      answerWith(
        index === 2
          ? "I do not know"
          : extra.patterns[index].situations[0].sample,
      );
      if (index === 2)
        expect(screen.getByText(/还没用上句型里的/)).toBeTruthy();
      fireEvent.click(
        screen.getByRole("button", { name: /下一项|去开口回答/ }),
      );
    });
    expect(latest.listen!.episodes[id].pattern).toEqual({
      items: 9,
      firstTry: 5,
    });

    // Speaking: two questions answered, the retelling skipped.
    for (const question of extra.speak) {
      answerWith(question.sample);
      expect(
        screen.getByText(
          new RegExp(
            `用到关键词 ${question.keywords.length}/${question.keywords.length} 个`,
          ),
        ),
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "我说出来了" }));
    }
    fireEvent.click(screen.getByRole("button", { name: "说不出来，看参考" }));
    expect(screen.getByText(extra.retell.sampleZh)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "还不行，下次再练" }));
    const spoken = extra.speak.reduce(
      (sum, item) => sum + item.keywords.length,
      0,
    );
    expect(latest.listen!.episodes[id].speak).toEqual({
      answers: 2,
      keywordHits: spoken,
      keywordTotal: spoken + extra.retell.keywords.length,
      selfOk: 2,
    });

    expect(screen.getByText(/登录后可以用跟读校验/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "看小结" }));
    expect(screen.getByText(episode.patterns[0].en)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "完成这一集" }));
    expect(latest.listen!.episodes[id].done).toBe(localDate());
    expect(screen.getByRole("button", { name: "下一集" })).toBeTruthy();
  });
});

describe("English-first mode", () => {
  it("shows questions and situations in English and drops the Chinese cue", async () => {
    const story = await loadStory("work");
    const episode = story.episodes[0];
    const extra = story.extras!.episodes[0];
    render(<Harness prefs={{ support: "en" }} />);
    fireEvent.click(screen.getByRole("button", { name: /下一集 · 新工作/ }));
    expect(await screen.findByText(episode.sceneEn!)).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(episode.questions[0].promptEn!.replace(/[?]/g, "\\?")),
      ),
    ).toBeTruthy();
    expect(
      screen.getAllByLabelText(episode.questions[0].optionsEn![0]).length,
    ).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: /句型/ }));
    fireEvent.click(screen.getByRole("button", { name: "排不出来" }));
    fireEvent.click(screen.getByRole("button", { name: "下一项" }));
    // "Say it with other words" becomes listen-and-say-from-memory: no Chinese sentence.
    expect(screen.queryByText(episode.patterns[0].examples[1].zh)).toBeNull();
    expect(screen.getByRole("button", { name: /听这句话/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "说不出来，看参考" }));
    fireEvent.click(screen.getByRole("button", { name: "下一项" }));
    expect(screen.getByText(extra.patterns[0].situations[0].en!)).toBeTruthy();
  });
});

describe("stage check", () => {
  it("plays an unseen dialogue at most twice, hides the text, and records the first attempt", async () => {
    const story = await loadStory("work");
    const check = story.extras!.checks[0];
    render(<Harness />);
    fireEvent.click(
      screen.getAllByRole("button", { name: /听完第 4 集后/ })[0],
    );
    expect(
      await screen.findByRole("heading", { name: check.titleZh }),
    ).toBeTruthy();
    expect(screen.queryByText(check.lines[0].en)).toBeNull();
    expect(screen.getByRole("button", { name: "提交" })).toHaveProperty(
      "disabled",
      true,
    );

    fireEvent.click(screen.getByRole("button", { name: "播放对话" }));
    check.questions.forEach((question, index) =>
      fireEvent.click(
        screen.getByLabelText(
          index === 3 ? question.options[1] : question.options[0],
        ),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(latest.listen!.checks![checkId("work", 4)]).toEqual([
      expect.objectContaining({ plays: 1, correct: 3, total: 4 }),
    ]);
    expect(screen.getByText(check.lines[0].en)).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: "返回剧集列表" }).at(-1)!,
    );
    expect(screen.getAllByRole("button", { name: /首次 3\/4/ })).toHaveLength(
      1,
    );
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
