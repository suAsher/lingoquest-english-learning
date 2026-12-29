import { describe, expect, it } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { applyEvidence, type EvidenceState } from "../learning/evidence";
import { parseProgress, serializeProgress } from "../learning/storage";
import type { Progress } from "../learning/types";
import { listenCatalog } from "../listen/catalog";
import { applyListenEvent } from "../listen/state";
import { findPassage, readerPassages } from "../reader/content";
import { answerChallenge, applyChallenge, challengeTasks } from "./challenge";
import { foxLine } from "./fox";
import { mapNote, mapReport } from "./map";
import {
  applyMonth,
  monthNote,
  monthReport,
  offerMonth,
  parseMonthState,
  pickMonth,
} from "./month";
import { applyRoute, routeSteps, type RouteState } from "./route";
import { suggestion } from "./suggest";

const at = (day: string, second = 0) =>
  new Date(Date.parse(`${day}T12:00:00`) + second * 1000).toISOString();
const learner = (more: Partial<Progress> = {}): Progress => ({
  ...createInitialProgress(),
  ...more,
});
const answers = (
  state: EvidenceState | undefined,
  id: string,
  letter: "b" | "q",
  results: boolean[],
  day: string,
  aids?: ["early"],
) =>
  results.reduce<EvidenceState | undefined>(
    (latest, ok, i) =>
      applyEvidence(
        latest,
        { type: "answer", id, slot: `${letter}${i}`, ok, aids },
        at(day, i),
      ),
    state,
  );
const hear = (listen: Progress["listen"], id: string, day: string, plays = 1) =>
  applyListenEvent(
    listen,
    { type: "blind", id, plays, answered: 2, correct: 1 },
    at(day),
  );
const [a] = challengeTasks;
const start = applyChallenge(
  undefined,
  answerChallenge(a, a.sample).event,
  at("2026-11-20"),
);
/** First records: an easy episode, a first-stage text and the first weekly task. */
const base = learner({
  challenge: start,
  listen: hear(undefined, "work-1", "2026-11-20"),
  evidence: answers(
    answers(undefined, "work-1", "b", [true, false], "2026-11-20"),
    "my-morning",
    "q",
    [true, false],
    "2026-11-20",
  ),
});

describe("the monthly set", () => {
  it("opens thirty days after the first weekly task, once a month", () => {
    expect(monthReport(learner(), "2026-12-26")).toBeNull();
    expect(monthReport(base, "2026-12-19")).toMatchObject({
      open: false,
      opens: "2026-12-20",
    });
    expect(offerMonth(base, "2026-12-19")).toBe(false);
    expect(monthNote(base, "2026-12-19")).toBe("12 月 20 日开放");
    expect(monthReport(base, "2026-12-20")).toMatchObject({
      open: true,
      month: 1,
    });
    expect(monthReport(base, "2027-01-19")?.month).toBe(2);
    expect(suggestion(base, "2026-12-20")?.kind).toBe("month");
    const skipped = learner({
      ...base,
      month: applyMonth(undefined, { type: "skip", month: 1 }),
    });
    expect(offerMonth(skipped, "2026-12-20")).toBe(false);
    expect(offerMonth(skipped, "2027-01-19")).toBe(true);
  });

  it("picks new material at the level of the first records and keeps it", () => {
    const entry = pickMonth(base, "2026-12-20");
    expect(entry.listen).toBe("work-2");
    expect(findPassage(entry.read!)?.stage).toBe(
      findPassage("my-morning")?.stage,
    );
    expect(entry.read).not.toBe("my-morning");
    expect(entry.speak).toBe("invite-b");
    const state = applyMonth(undefined, { type: "open", month: 1, ...entry });
    expect(
      applyMonth(state, {
        type: "open",
        month: 1,
        day: "2026-12-21",
        listen: "trip-1",
      }),
    ).toBe(state);
    const saved = parseProgress(
      serializeProgress(learner({ ...base, month: state })),
    );
    expect(saved.month).toEqual(state);
  });

  it("records each part apart and compares only results without help", () => {
    const entry = pickMonth(base, "2026-12-20");
    let progress = learner({
      ...base,
      month: applyMonth(undefined, { type: "open", month: 1, ...entry }),
    });
    expect(monthReport(progress, "2026-12-20")?.status).toBe(
      "听力、阅读、表达待做",
    );
    progress = learner({
      ...progress,
      evidence: answers(
        progress.evidence,
        entry.read!,
        "q",
        [true, true],
        "2026-12-21",
      ),
    });
    const report = monthReport(progress, "2026-12-21")!;
    expect(report.status).toBe("阅读已记录，听力、表达待做");
    expect(report.parts[1]).toMatchObject({
      text: "第一次独立答对 2/2",
      change: "第一份同难度记录是 1/2，这次 2/2。",
    });
    progress = learner({
      ...progress,
      listen: hear(progress.listen, entry.listen!, "2026-12-22", 3),
      evidence: answers(
        progress.evidence,
        entry.listen!,
        "b",
        [true, true],
        "2026-12-22",
        ["early"],
      ),
      challenge: applyChallenge(
        progress.challenge,
        answerChallenge(challengeTasks[1], "Could you join the call on Sunday?")
          .event,
        at("2026-12-22"),
      ),
    });
    const done = monthReport(progress, "2026-12-22")!;
    expect(done.finished).toBe(true);
    expect(done.parts[0].text).toBe("用了帮助，听了 3 遍后作答");
    expect(done.parts[0].change).toBeUndefined();
    expect(done.parts[2].text).toBe("日期有误");
    expect(monthNote(progress, "2026-12-22")).toContain("已完成");
    expect(offerMonth(progress, "2026-12-22")).toBe(false);
  });

  it("goes on when nothing new is left, and refuses damaged records", () => {
    const passages = Object.fromEntries(
      readerPassages.map(({ id }) => [id, {} as never]),
    );
    const listen = listenCatalog
      .flatMap((story) => story.episodes.map(({ n }) => `${story.id}-${n}`))
      .reduce<
        Progress["listen"]
      >((state, id) => hear(state, id, "2026-12-01"), undefined);
    const entry = pickMonth(
      learner({ ...base, listen, reader: { passages } as never }),
      "2026-12-20",
    );
    expect(entry).toEqual({ day: "2026-12-20", speak: "invite-b" });
    expect(
      parseMonthState({
        items: { 1: { day: "2026-12-20", listen: "gone-1", read: "gone" } },
      }),
    ).toEqual({ items: { 1: { day: "2026-12-20" } } });
    for (const bad of [
      null,
      {},
      { items: { x: { day: "2026-12-20" } } },
      { items: { 1: { day: "soon" } } },
      { items: {}, skipped: -1 },
    ])
      expect(() => parseMonthState(bad)).toThrow("月度挑战");
  });
});

describe("the map", () => {
  it("counts heard, understood alone and left, and lists each episode", () => {
    let progress = learner({
      listen: hear(
        hear(undefined, "work-1", "2026-12-01"),
        "work-2",
        "2026-12-02",
      ),
      evidence: answers(undefined, "work-1", "b", [true, true], "2026-12-01"),
    });
    progress = learner({
      ...progress,
      evidence: answers(
        progress.evidence,
        "work-2",
        "b",
        [true, true],
        "2026-12-02",
        ["early"],
      ),
    });
    const [work, city] = mapReport(progress).places;
    expect(work).toMatchObject({
      total: 14,
      heard: 2,
      alone: 1,
      left: 12,
      next: "work-3",
    });
    expect(work.episodes.map((item) => item.text).slice(0, 3)).toEqual([
      "第一次就独立听懂",
      "听过，答对 2/2，暂无独立作答，没听到就先选了 2 题",
      "还没听",
    ]);
    expect(city).toMatchObject({ heard: 0, next: "city-1" });
    expect(mapNote(progress)).toBe("去过 1/10 个地方");
  });

  it("gives the badge for taking part, hints included, without calling it ability", () => {
    let route: RouteState | undefined;
    for (const { id, kind } of routeSteps)
      if (kind !== "invite") {
        route = applyRoute(route, { type: "hint", id });
        route = applyRoute(route, { type: "answer", id });
      }
    const report = mapReport(learner({ route, challenge: start }));
    expect(report.badge).toEqual({
      earned: true,
      text: "七次任务都走完了，其中 6 次看了提示",
    });
    expect(report.abilities).toEqual([
      "邀请同事参加电话会议：独立做到 1 个新情境",
    ]);
    expect(mapReport(learner({ route })).badge.earned).toBe(false);
  });
});

describe("the fox", () => {
  it("speaks only about something that happened", () => {
    expect(foxLine(learner(), "2026-12-26")).toBe("");
    expect(foxLine(base, "2026-11-20")).toBe("");
    expect(foxLine(base, "2026-11-21", { title: "第一天", line: 5 })).toBe(
      "上次《第一天》停在第 6 句，要接着听吗？",
    );
    expect(foxLine(base, "2026-11-21", { title: "第一天", line: -1 })).toBe(
      "上次在听《第一天》，要接着听吗？",
    );
    expect(foxLine(base, "2026-11-21")).toContain("五项都说对了");
    const plain = learner({ listen: base.listen, evidence: base.evidence });
    expect(foxLine(plain, "2026-11-21")).toBe("");
    expect(foxLine(plain, "2026-11-23")).toContain("欢迎回来");
    const corrected = answers(
      plain.evidence,
      "my-morning",
      "q",
      [true, true],
      "2026-11-22",
    );
    expect(
      foxLine(learner({ ...plain, evidence: corrected }), "2026-11-23"),
    ).toBe("上次你订正了 1 道题。");
  });
});
