import { describe, expect, it } from "vitest";
import { getLearningDays } from "../learning/learning-days";
import { createInitialProgress } from "../learning/engine";
import { parseProgress, serializeProgress } from "../learning/storage";
import type { Progress } from "../learning/types";
import { isEpisodeId, listenCatalog, parseEpisodeId } from "../listen/catalog";
import { findPassage } from "../reader/content";
import { answerChallenge, applyChallenge, challengeTasks } from "./challenge";
import {
  answerFinal,
  applyRoute,
  finalAlone,
  nextRouteStep,
  parseRouteState,
  routeNote,
  routeParts,
  routeReport,
  routeSteps,
  sentencesShort,
  type RouteEvent,
  type RouteState,
} from "./route";
import { weekReport } from "./week";

const at = (minute: number, day = "2026-12-09") =>
  new Date(`${day}T12:${String(minute).padStart(2, "0")}:00`).toISOString();
const play = (...events: RouteEvent[]) =>
  events.reduce<RouteState | undefined>(
    (state, event, i) => applyRoute(state, event, at(i)),
    undefined,
  )!;
const learner = (more: Partial<Progress>): Progress => ({
  ...createInitialProgress(),
  ...more,
});
const samples = routeParts.map((part) => part.sample);

describe("the seven tasks", () => {
  it("use published episodes and passages under their real titles", () => {
    expect(routeSteps).toHaveLength(7);
    for (const { inputs } of routeSteps)
      for (const { type, id, title } of inputs) {
        if (type === "passage") {
          expect(findPassage(id)?.titleZh).toBe(title);
          continue;
        }
        expect(isEpisodeId(id)).toBe(true);
        const { storyId, n } = parseEpisodeId(id);
        expect(
          listenCatalog
            .find((story) => story.id === storyId)
            ?.episodes.find((item) => item.n === n)?.titleZh,
        ).toBe(title);
      }
  });
  it("have samples as long as they ask for", () => {
    for (const step of routeSteps)
      if (step.kind === "own")
        expect(sentencesShort(step, step.sample)).toBe(0);
    expect(sentencesShort(routeSteps[4], "We finished it. OK.")).toBe(2);
  });
});

describe("going through", () => {
  it("returns to the open task, moves on after handing in, and keeps skipped ones", () => {
    const state = play(
      { type: "open", id: "first-day" },
      { type: "answer", id: "first-day" },
      { type: "skip", id: "colleagues" },
      { type: "open", id: "scope" },
    );
    const saved = parseProgress(serializeProgress(learner({ route: state })));
    expect(saved.route).toEqual(state);
    const report = routeReport(saved);
    expect(report.done).toBe(1);
    expect(report.current?.step.id).toBe("scope");
    expect(report.steps[1]).toMatchObject({
      status: "skipped",
      text: "先跳过了，还没做",
    });
    expect(nextRouteStep(saved, "scope")?.step.id).toBe("update");
    expect(routeNote(saved)).toContain("1/7 · 接着做「项目范围」");
    const later = applyRoute(state, { type: "answer", id: "colleagues" });
    expect(later.items.colleagues.skipped).toBeUndefined();
  });

  it("offers a skipped task again once nothing else is open", () => {
    const events = routeSteps.flatMap<RouteEvent>(({ id, kind }) =>
      id === "colleagues"
        ? [{ type: "skip", id }]
        : kind === "invite"
          ? [{ type: "skip", id }]
          : [{ type: "answer", id }],
    );
    const report = routeReport(learner({ route: play(...events) }));
    expect(report.finished).toBe(false);
    expect(report.current?.step.id).toBe("colleagues");
  });

  it("counts an invitation answered anywhere as the third task", () => {
    const challenge = applyChallenge(
      undefined,
      answerChallenge(challengeTasks[0], challengeTasks[0].sample).event,
    );
    const report = routeReport(learner({ challenge }));
    expect(report.steps[2]).toMatchObject({
      status: "done",
      text: "已独立做到",
    });
  });
});

describe("what is said about the results", () => {
  it("keeps the first try and never turns the learner's own verdict into a pass", () => {
    const state = play(
      { type: "answer", id: "update" },
      { type: "self", id: "update", ok: true },
      { type: "hint", id: "update" },
    );
    expect(state.items.update.hint).toBeUndefined();
    const [, , , , update] = routeReport(learner({ route: state })).steps;
    expect(update.text).toBe("没看提示，自己对照：说到了");
    expect(
      weekReport(learner({ route: state }), "2026-12-09", "this").scenes,
    ).toEqual([]);
  });

  it("counts the last task alone only with three parts and no hint", () => {
    const right = answerFinal(samples).event;
    const two = answerFinal([
      samples[0],
      "We could launch on June 13.",
      samples[2],
    ]);
    expect(two.checks.map(({ verdict }) => verdict)).toEqual([
      "pass",
      "conflict",
      "pass",
    ]);
    let state = play(two.event, right);
    expect(finalAlone(state.items.final)).toBe(false);
    expect(routeReport(learner({ route: state })).steps[6].text).toBe(
      "没看提示，第一次独立通过 2/3 项，已订正",
    );
    state = play({ type: "hint", id: "final" }, right);
    expect(finalAlone(state.items.final)).toBe(false);
    expect(routeReport(learner({ route: state })).hinted).toBe(1);
    state = play(right);
    expect(finalAlone(state.items.final)).toBe(true);
    const progress = learner({ route: state });
    expect(
      weekReport(progress, "2026-12-09", "this").scenes.map(({ id }) => id),
    ).toEqual(["final"]);
    expect(getLearningDays(progress)).toEqual(["2026-12-09"]);
  });

  it("stores no words, ignores resends and drops retired tasks", () => {
    const { event } = answerFinal(["zebra", "zebra", "zebra"]);
    const state = applyRoute(undefined, event, at(1));
    expect(applyRoute(state, event, at(1))).toBe(state);
    expect(JSON.stringify(state)).not.toContain("zebra");
    expect(
      parseRouteState({ at: "retired", items: { ...state.items, retired: 1 } }),
    ).toEqual(state);
    for (const bad of [
      { items: { final: { last: state.items.final.first } } },
      { items: { final: { first: { at: "x", rules: 1 } } } },
      { items: { final: { self: "yes" } } },
    ])
      expect(() => parseRouteState(bad)).toThrow("职场路线记录");
  });
});
