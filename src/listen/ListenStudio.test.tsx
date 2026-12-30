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
import { playLines } from "./player";
import { checkFrame, questionLine } from "./answers";
import { addDays } from "../vocab/engine";
import { savedCount } from "../vocab/engine";
import { episodeReviews } from "./state";
import ListenStudio from "./ListenStudio";
import {
  applyListenEvent,
  canFinishEpisode,
  listenReviews,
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
function Harness({
  prefs,
  listen,
  ...props
}: {
  prefs?: Progress["prefs"];
  listen?: Progress["listen"];
} & Partial<React.ComponentProps<typeof ListenStudio>>) {
  const [progress, setProgress] = useState<Progress>(() => ({
    ...createInitialProgress(),
    ...(prefs ? { prefs } : {}),
    ...(listen ? { listen } : {}),
  }));
  latest = progress;
  return (
    <ListenStudio
      {...props}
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
  it("ships ten storylines with keyed answers that match the text", async () => {
    expect(listenCatalog.map((story) => story.id)).toEqual([
      "work",
      "city",
      "trip",
      "campus",
      "school",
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
        expect(episode.questions).toHaveLength(2);
        expect(episode.dictation).toHaveLength(3);
        for (const question of episode.questions) {
          expect(question.optionsEn).toHaveLength(3);
          expect(questionLine(episode, question)).toBeGreaterThanOrEqual(0);
        }
      }
      for (const extra of story.extras!.episodes) {
        expect(extra.speak).toHaveLength(2);
        expect(extra.patterns).toHaveLength(3);
        for (const drill of extra.patterns)
          for (const situation of drill.situations) {
            expect(situation.en).toBeTruthy();
            expect(
              checkFrame(drill.frame, situation.sample, situation.sample)
                .matched,
            ).toBe(true);
          }
      }
      for (const check of story.extras!.checks)
        for (const question of check.questions) {
          expect(question.answer).toBe(0);
          expect(questionLine(check, question)).toBeGreaterThanOrEqual(0);
        }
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
    state = applyListenEvent(state, {
      type: "blind",
      id: trip,
      plays: 1,
      answered: 2,
      correct: 1,
    });
    state = applyListenEvent(
      state,
      { type: "done", id: trip, day: "2026-12-01" },
      "2026-12-01T02:00:00.000Z",
    );
    expect(nextEpisodeId(state)).toBe(episodeId("trip", 2));
  });

  it("never credits skips, visits, bookmarking or partial listening as completion", () => {
    const day = "2026-12-01";
    const done = { type: "done", id: first, day } as const;
    let state = applyListenEvent(undefined, done);
    expect(state.episodes).toEqual({});
    state = applyListenEvent(state, {
      type: "favorite",
      id: first,
      value: true,
    });
    state = applyListenEvent(state, { type: "skip", id: first, day });
    state = applyListenEvent(state, {
      type: "blind",
      id: first,
      plays: 0,
      answered: 2,
      correct: 2,
    });
    state = applyListenEvent(state, {
      type: "blind",
      id: first,
      plays: 1,
      answered: 1,
      correct: 1,
    });
    expect(canFinishEpisode(state.episodes[first])).toBe(false);
    expect(doneCount(applyListenEvent(state, done))).toBe(0);
    expect(nextEpisodeId(state)).toBe("work-2");
    expect(parseListenState(state).episodes[first]).toMatchObject({
      favorite: true,
      skipped: day,
    });
    expect(
      nextEpisodeId(applyListenEvent(state, { type: "open", id: first })),
    ).toBe(first);
  });

  it("roundtrips individual retries, deduplicates and preserves the first result and completion day", () => {
    const day = "2026-12-01",
      due = "2026-12-02";
    const blind = {
      type: "blind",
      id: first,
      plays: 1,
      answered: 2,
      correct: 1,
    } as const;
    const wrong = {
      type: "review",
      id: first,
      kind: "blind",
      index: 0,
      label: "第一题",
      due,
    } as const;
    let state = applyListenEvent(undefined, blind);
    state = applyListenEvent(state, { type: "done", id: first, day });
    state = applyListenEvent(state, wrong);
    state = applyListenEvent(state, wrong);
    state = applyListenEvent(state, { ...wrong, kind: "speak" });
    expect(listenReviews(state, day)).toEqual([]);
    expect(listenReviews(state, due)).toHaveLength(2);
    expect(
      parseProgressData({ ...createInitialProgress(), listen: state }).listen,
    ).toEqual(state);
    const bad = {
      episodes: {
        [first]: {
          ...state.episodes[first],
          reviews: [{ ...wrong, index: 2 }],
        },
      },
    };
    expect(() => parseListenState(bad)).toThrow();
    state = applyListenEvent(state, { ...blind, correct: 2, day: due });
    state = applyListenEvent(state, { type: "done", id: first, day: due });
    state = applyListenEvent(state, {
      type: "reviewed",
      id: first,
      kind: "blind",
      index: 0,
      day: due,
    });
    expect(listenReviews(state, due).map((item) => item.kind)).toEqual([
      "speak",
    ]);
    expect(parseListenState(state).episodes[first]).toMatchObject({
      done: day,
      blind: { correct: 1 },
      reviewDays: [due],
    });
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
  it("blocks early completion, even on an interrupted playback, and separates bookmarks from skips", async () => {
    render(<Harness initialEpisode="work-1" />);
    vi.mocked(playLines).mockResolvedValueOnce(false);
    fireEvent.click(await screen.findByRole("button", { name: "播放整段" }));
    await screen.findByText(/刚才没听完/);
    expect(screen.getByRole("button", { name: "核对答案" })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: /小结/ }));
    expect(screen.queryByRole("button", { name: "完成这一集" })).toBeNull();
    expect(screen.getByRole("button", { name: "去盲听答题" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "收藏本集" }));
    fireEvent.click(screen.getByRole("button", { name: "暂时跳过" }));
    expect(screen.getByText(/收藏的剧集/)).toBeTruthy();
    expect(latest.listen!.episodes["work-1"]).toMatchObject({
      favorite: true,
      skipped: localDate(),
      done: null,
    });
    expect(nextEpisodeId(latest.listen)).toBe("work-2");
  });

  it("revisits a single blind question and links the correct episode to reading and script practice", async () => {
    const id = "work-1";
    const episode = (await loadStory("work")).episodes[0];
    const [q, other] = episode.questions;
    const onReadNext = vi.fn(),
      onScriptNext = vi.fn();
    const retry = {
      id,
      kind: "blind" as const,
      index: 0,
      label: q.promptZh,
      due: localDate(),
    };
    let listen = applyListenEvent(undefined, {
      type: "blind",
      id,
      plays: 1,
      answered: 2,
      correct: 1,
    });
    listen = applyListenEvent(listen, { type: "review", ...retry });
    render(
      <Harness
        listen={listen}
        initialReview={retry}
        onReadNext={onReadNext}
        onScriptNext={onScriptNext}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "播放原句" }));
    await screen.findByText("已听 1 遍");
    expect(playLines).toHaveBeenLastCalledWith(
      [expect.objectContaining({ url: "/media/listen/work/1-3.m4a" })],
      expect.anything(),
    );
    expect(screen.queryByText(other.promptZh, { exact: false })).toBeNull();
    fireEvent.click(screen.getByLabelText(q.options[q.answer]));
    fireEvent.click(screen.getByRole("button", { name: "核对答案" }));
    fireEvent.click(screen.getByRole("button", { name: "返回小结" }));
    expect(latest.listen!.episodes[id].blind?.correct).toBe(1);
    expect(latest.listen!.episodes[id].reviews).toBeUndefined();
    expect(latest.listen!.episodes[id].reviewDays).toEqual([localDate()]);
    fireEvent.click(screen.getByRole("button", { name: /去朗读《新同事》/ }));
    fireEvent.click(screen.getByRole("button", { name: /练讲稿/ }));
    expect(onReadNext).toHaveBeenCalledWith(id);
    expect(onScriptNext).toHaveBeenCalledWith(id);
  });

  it("saves a phrase once and reviews it with the meaning it had", async () => {
    const id = "career-1";
    render(<Harness initialEpisode={id} />);
    fireEvent.click(await screen.findByRole("button", { name: /精听/ }));
    fireEvent.click(screen.getByRole("button", { name: "全部显示" }));
    fireEvent.click(screen.getByText("held"));
    fireEvent.click(
      await screen.findByRole("button", { name: "收藏短语 hold up" }),
    );
    // The other word of the phrase shares the saved state.
    fireEvent.click(screen.getByRole("button", { name: "关闭释义" }));
    fireEvent.click(screen.getByText("everything").nextElementSibling!);
    expect(
      await screen.findByRole("button", { name: "已在生词本" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭释义" }));
    expect(latest.vocab!.book).toHaveLength(1);
    expect(Object.values(latest.vocab!.bookAs!)).toEqual([
      { term: "hold up", zh: "拖延，耽误" },
    ]);
    fireEvent.click(screen.getByRole("button", { name: /小结/ }));
    fireEvent.click(screen.getByRole("button", { name: /hold up.*再练/ }));
    fireEvent.click(screen.getByRole("button", { name: "对照释义" }));
    expect(await screen.findByText("拖延，耽误")).toBeTruthy();
  });

  it("saves the single word next to its phrase, and removes each alone", async () => {
    const id = "career-1";
    render(<Harness initialEpisode={id} />);
    fireEvent.click(await screen.findByRole("button", { name: /精听/ }));
    fireEvent.click(screen.getByRole("button", { name: "全部显示" }));
    fireEvent.click(screen.getByText("held"));
    fireEvent.click(
      await screen.findByRole("button", { name: "收藏短语 hold up" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "只收藏单词 hold" }));
    const waiting = () =>
      episodeReviews(id, latest.listen!.episodes[id]).map((r) => r.label);
    expect(waiting()).toEqual(["hold up", "hold"]);
    expect(savedCount(latest.vocab)).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "已在生词本" }));
    expect(waiting()).toEqual(["hold"]);
    expect(savedCount(latest.vocab)).toBe(1);
    expect(
      screen.getByRole("button", { name: "收藏短语 hold up" }),
    ).toBeTruthy();
  });

  it("marks a usual meaning as such and shows the sentence with it", async () => {
    render(<Harness initialEpisode="career-1" />);
    fireEvent.click(await screen.findByRole("button", { name: /精听/ }));
    fireEvent.click(screen.getByRole("button", { name: "全部显示" }));
    fireEvent.click(screen.getByText("payment"));
    expect(
      await screen.findByText(/这是常见义，请结合本句：支付那部分/),
    ).toBeTruthy();
  });

  it("keeps a starred word in the book after contextual recall", async () => {
    const id = "work-1";
    render(<Harness initialEpisode={id} />);
    fireEvent.click(await screen.findByRole("button", { name: /精听/ }));
    fireEvent.click(screen.getAllByRole("button", { name: "看文字" })[3]);
    fireEvent.click(screen.getByText("nervous"));
    fireEvent.click(await screen.findByRole("button", { name: "加入生词本" }));
    expect(latest.listen!.episodes[id].reviews).toEqual([
      expect.objectContaining({ kind: "word", label: "nervous", line: 3 }),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "关闭释义" }));
    fireEvent.click(screen.getByRole("button", { name: /小结/ }));
    fireEvent.click(screen.getByRole("button", { name: /nervous.*再练/ }));
    fireEvent.click(screen.getByRole("button", { name: "听原句" }));
    expect(playLines).toHaveBeenLastCalledWith(
      [expect.objectContaining({ url: "/media/listen/work/1-3.m4a" })],
      expect.anything(),
    );
    fireEvent.click(screen.getByRole("button", { name: "对照释义" }));
    fireEvent.click(screen.getByRole("button", { name: "想起来了" }));
    // Practised before its day: the plan stays, as the page says.
    expect(latest.listen!.episodes[id].reviews).toHaveLength(1);
    expect(latest.vocab?.book).toContain(2078);
  });

  it("names the incorrect blank and schedules just that sentence", async () => {
    const id = "work-1";
    const episode = (await loadStory("work")).episodes[0];
    render(<Harness initialEpisode={id} />);
    fireEvent.click(await screen.findByRole("button", { name: /听写/ }));
    episode.dictation[0].blanks.forEach((blank, i) =>
      fireEvent.change(screen.getByLabelText(`第 ${i + 1} 个空`), {
        target: { value: i ? blank : "typo" },
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "检查" }));
    expect(screen.getByText(/第 1 个空还不对/)).toBeTruthy();
    expect(
      screen.getByLabelText("第 1 个空").getAttribute("aria-invalid"),
    ).toBe("true");
    expect(latest.listen!.episodes[id].reviews).toEqual([
      expect.objectContaining({ kind: "dictation", index: 0 }),
    ]);
  });

  it("reopens just a retelling with self-assessment, without keyword scores", async () => {
    const id = "work-1";
    const retry = {
      id,
      kind: "speak" as const,
      index: 2,
      label: "用自己的话复述这一集",
      due: localDate(),
    };
    const listen = applyListenEvent(undefined, { type: "review", ...retry });
    render(<Harness listen={listen} />);
    fireEvent.click(screen.getByRole("button", { name: /复述这一集/ }));
    const box = await screen.findByLabelText("你的复述");
    // Prompt words alone are not a retelling, and the box stays open.
    fireEvent.change(box, { target: { value: "first day nervous boss" } });
    fireEvent.click(screen.getByRole("button", { name: "核对" }));
    expect(screen.getByText(/现在还只是提示词/)).toBeTruthy();
    fireEvent.change(box, {
      target: {
        value:
          "Lin starts a new job. A colleague gives her a tour. Then she sees her boss.",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "核对" }));
    expect(screen.getByText(/对照故事自查/)).toBeTruthy();
    expect(screen.queryByText(/用到关键词|没用到/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "我说出来了" }));
    expect(latest.listen!.episodes[id].reviews).toBeUndefined();
    expect(latest.listen!.episodes[id].speak).toBeNull();
  });

  it("follows a discussion episode with questions that are never stored", async () => {
    const id = "ideas-1";
    let listen = applyListenEvent(undefined, {
      type: "blind",
      id,
      plays: 1,
      answered: 2,
      correct: 2,
      day: localDate(),
    } as Parameters<typeof applyListenEvent>[1]);
    listen = applyListenEvent(listen, { type: "step", id, step: "summary" });
    render(<Harness listen={listen} initialEpisode={id} />);
    fireEvent.click(await screen.findByRole("button", { name: /追问/ }));
    const before = JSON.stringify(latest.listen);
    fireEvent.click(screen.getByRole("button", { name: "想不起来，看原话" }));
    expect(screen.getByText(/heating every flat all day/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下一个追问" }));
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "I think nurses can't, because they touch patients." },
    });
    fireEvent.click(screen.getByRole("button", { name: "看看还缺什么" }));
    expect(screen.getByText(/✓ 观点.*✓ 理由.*○ 例子/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "下一个追问" }));
    fireEvent.click(screen.getByRole("button", { name: "完成追问" }));
    expect(screen.getByRole("button", { name: /追问/ })).toBeTruthy();
    expect(JSON.stringify(latest.listen)).toBe(before);
  });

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
    await screen.findByText("已听 1 遍");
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
    fireEvent.click(
      screen.getByRole("button", { name: "重听原句 · 第 12 句" }),
    );
    expect(playLines).toHaveBeenLastCalledWith(
      [{ url: "/media/listen/work/1-11.m4a", text: episode.lines[11].en }],
      expect.objectContaining({ rate: 0.8 }),
    );
    expect(latest.listen!.episodes[id].reviews).toEqual([
      expect.objectContaining({
        kind: "blind",
        index: 1,
        due: addDays(localDate(), 1),
      }),
    ]);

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
      if (index === 0) {
        // An unfinished sentence stays open. A different wording is the learner's call.
        answerWith("Let me show you the");
        expect(screen.getByText(/还没说完/)).toBeTruthy();
        answerWith("Let me show you the best way there.");
        expect(screen.getByText(/和例句说法不同/)).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "意思对，算会了" }));
      } else {
        answerWith(pattern.examples[1].en);
        expect(screen.getByText("和例句一致。")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "下一项" }));
      }
      // A wrong pattern on the last situation is reported, not accepted.
      answerWith(
        index === 2
          ? "I do not know"
          : extra.patterns[index].situations[0].sample,
      );
      if (index === 2) {
        // The box still holds what was written, and the reference waits for a tap.
        expect(screen.getByText(/还没用上句型/)).toBeTruthy();
        expect(screen.queryByText(extra.patterns[2].situations[0].sample)).toBe(
          null,
        );
        fireEvent.click(screen.getByRole("button", { name: "修改后再试" }));
        expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe(
          "I do not know",
        );
        answerWith("I still do not know");
        fireEvent.click(screen.getByRole("button", { name: "看参考说法" }));
        expect(
          screen.getByText(extra.patterns[2].situations[0].sample),
        ).toBeTruthy();
      }
      fireEvent.click(
        screen.getByRole("button", { name: /下一项|去开口回答/ }),
      );
    });
    expect(latest.listen!.episodes[id].pattern).toEqual({
      items: 9,
      firstTry: 4,
      self: 1,
    });

    // Speaking: two questions answered, the retelling skipped.
    for (const [i, question] of extra.speak.entries()) {
      answerWith(i ? "I feel excited and a bit scared." : question.sample);
      expect(
        screen.getByText(i ? /这是开放题/ : /检查有没有答到问题的重点/),
      ).toBeTruthy();
      expect(screen.queryByText(/用到关键词|没用到/)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "我说出来了" }));
    }
    fireEvent.click(screen.getByRole("button", { name: "说不出来，看参考" }));
    expect(screen.getByText(extra.retell.sampleZh)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "还不行，下次再练" }));
    const spoken = extra.speak[0].keywords.length;
    expect(latest.listen!.episodes[id].speak).toEqual({
      answers: 2,
      keywordHits: spoken,
      keywordTotal: spoken + extra.retell.keywords.length,
      selfOk: 2,
    });

    expect(screen.getByText(/登录后可以用跟读校验/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "看小结" }));
    expect(latest.listen!.episodes[id].reviews).toContainEqual(
      expect.objectContaining({ kind: "speak", index: 2 }),
    );
    expect(screen.queryByText(/开口用到的关键词/)).toBeNull();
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
      // The episode before it was not heard, so nothing of the story is told.
      await screen.findByRole("heading", {
        name: `第 ${check.after} 集之后的对话`,
      }),
    ).toBeTruthy();
    expect(screen.queryByText(check.lines[0].en)).toBeNull();
    // A later question can tell the answer to an earlier one.
    expect(screen.queryByRole("button", { name: "提交" })).toBeNull();
    expect(screen.getByRole("button", { name: "下一题" })).toHaveProperty(
      "disabled",
      true,
    );

    fireEvent.click(screen.getByRole("button", { name: "播放对话" }));
    await screen.findByText("已听 1/2 遍");
    check.questions.forEach((question, index) => {
      fireEvent.click(
        screen.getByLabelText(
          index === 3 ? question.options[1] : question.options[0],
        ),
      );
      if (index < 3)
        fireEvent.click(screen.getByRole("button", { name: "下一题" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "提交" }));
    expect(latest.listen!.checks![checkId("work", 4)]).toEqual([
      expect.objectContaining({ plays: 1, correct: 3, total: 4 }),
    ]);
    expect(screen.getByText(check.lines[0].en)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /重听原句/ }));
    const replayed = questionLine(check, check.questions[3]);
    expect(playLines).toHaveBeenLastCalledWith(
      [
        {
          url: `/media/listen/work/c4-${replayed}.m4a`,
          text: check.lines[replayed].en,
        },
      ],
      expect.anything(),
    );
    expect(latest.listen!.checks![checkId("work", 4)]).toHaveLength(1);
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
    const started = applyListenEvent(undefined, {
      type: "blind",
      id: episodeId("work", 1),
      plays: 1,
      answered: 2,
      correct: 2,
    });
    const listen = applyListenEvent(started, {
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
