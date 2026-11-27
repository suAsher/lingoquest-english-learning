import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInitialProgress } from "../learning/engine";
import { createInitialAdventure } from "../adventure/defaults";
import { adventureEncounters } from "../adventure/content";
import TodayHome from "./TodayHome";
import AdventureJournal from "./AdventureJournal";
import { reduceDefense } from "../defense/engine";
import { applyAdventureAction } from "../adventure/engine";
import { ensureDailyPlan } from "../learning/daily-journey";
import { localDate } from "../learning/engine";

afterEach(cleanup);
function actions() {
  return {
    onDaily: vi.fn(),
    onDefense: vi.fn(),
    onEncounter: vi.fn(),
    onReview: vi.fn(),
    onCourse: vi.fn(),
    onScenario: vi.fn(),
    onFeed: vi.fn(),
  };
}
it("gives a real next step, daily progress and distinct learning/game entrances", () => {
  const callbacks = actions();
  render(<TodayHome progress={createInitialProgress()} {...callbacks} />);
  expect(screen.getByRole("region", { name: "继续今天" })).toBeTruthy();
  expect(screen.getByText("0 / 4")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "继续今日路线" }));
  expect(callbacks.onDaily).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "进入我的远征" }));
  expect(callbacks.onDefense).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "进入生活对话" }));
  expect(callbacks.onEncounter).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "去看英语短片" }));
  expect(callbacks.onFeed).toHaveBeenCalledOnce();
  expect(document.querySelector("video")).toBeNull();
});
it("renders honest empty records and keeps review available", () => {
  const review = vi.fn();
  render(
    <AdventureJournal progress={createInitialProgress()} onReview={review} />,
  );
  expect(screen.getByText(/完成生活任务后/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "复习我收集的词句" }));
  expect(review).toHaveBeenCalledOnce();
  expect(screen.queryByText(/已经流利/)).toBeNull();
});
it("resumes the real saved army and unfinished sentence instead of offering a fresh start", () => {
  const callbacks = actions();
  let progress = createInitialProgress();
  progress = {
    ...progress,
    defense: reduceDefense(progress.defense, { type: "start", stage: 1 }),
  };
  progress = applyAdventureAction(progress, {
    type: "start",
    encounterId: adventureEncounters[0].id,
    intentId: adventureEncounters[0].intents[0].id,
  }).progress;
  render(<TodayHome progress={progress} {...callbacks} />);
  expect(screen.getByText("你的远征，停在这里。")).toBeTruthy();
  expect(screen.getByText("上次的话，还能接着说。")).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: /记忆背包，按自己的节奏复习/ }),
  );
  expect(callbacks.onReview).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: /沿主线，学一点新内容/ }));
  expect(callbacks.onCourse).toHaveBeenCalledOnce();
});
it("marks a genuinely finished daily route from its saved evidence without making a language level claim", () => {
  let progress = ensureDailyPlan(createInitialProgress());
  const day = localDate();
  progress = {
    ...progress,
    games: {
      ...progress.games,
      spokenDays: [day],
      dailyPlan: { ...progress.games.dailyPlan!, learningDone: true },
    },
    adventure: {
      ...progress.adventure,
      daily: { [day]: { waves: ["1:1"], missions: ["enc-1"] } },
    },
  };
  render(<TodayHome progress={progress} {...actions()} />);
  expect(screen.getByText("今天的小目标，已经完成。")).toBeTruthy();
  expect(screen.getByText("4 / 4")).toBeTruthy();
  expect(screen.getByText(/不代表口语等级/)).toBeTruthy();
});
it("shows actual saved expressions with assistance labels and real battle outcomes", () => {
  const encounter = adventureEncounters[0],
    intent = encounter.intents[0];
  const progress = {
    ...createInitialProgress(),
    adventure: {
      ...createInitialAdventure(),
      sequence: 1,
      activeAttemptId: "enc-1",
      attempts: {
        "enc-1": {
          id: "enc-1",
          encounterId: encounter.id,
          intentId: intent.id,
          runId: null,
          campWave: null,
          step: 2,
          responses: ["My own saved request.", "My real reply."],
          hintedSteps: [1],
          mistakes: 1,
          startedOn: "2026-10-28",
          completedOn: "2026-10-28",
          rewardClaimed: false,
          selfChecked: true,
          spokenOn: null,
        },
      },
      reports: [
        {
          runId: 1,
          stage: 1,
          difficulty: "story" as const,
          captain: "ranger" as const,
          day: "2026-10-28",
          outcome: "victory" as const,
          waves: 5,
          hp: 83,
          maxHp: 100,
          leaksByLane: [1, 0, 0] as [number, number, number],
          damageByHero: { ranger: 100, mage: 20, frost: 10 },
          relics: [],
          commands: { strike: 1, freeze: 0, repair: 0, supply: 1 },
        },
      ],
    },
  };
  const encounterAction = vi.fn();
  render(
    <AdventureJournal progress={progress} onEncounter={encounterAction} />,
  );
  expect(screen.getByText("My own saved request.")).toBeTruthy();
  expect(screen.getByText(/使用参考/)).toBeTruthy();
  expect(screen.getByText(/83 \/ 100/)).toBeTruthy();
  fireEvent.click(
    screen.getByRole("button", { name: `回看这段对话：${encounter.title}` }),
  );
  expect(encounterAction).toHaveBeenCalledWith("enc-1");
});
it("keeps an unfinished expression available to resume with its own saved identifier", () => {
  let progress = createInitialProgress();
  const encounter = adventureEncounters[0];
  progress = applyAdventureAction(progress, {
    type: "start",
    encounterId: encounter.id,
    intentId: encounter.intents[0].id,
  }).progress;
  const action = vi.fn();
  render(<AdventureJournal progress={progress} onEncounter={action} />);
  fireEvent.click(
    screen.getByRole("button", { name: `继续这段对话：${encounter.title}` }),
  );
  expect(action).toHaveBeenCalledWith(progress.adventure.activeAttemptId);
});
