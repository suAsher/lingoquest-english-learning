import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInitialDefense } from "../defense/defaults";
import { createInitialAdventure } from "../adventure/defaults";
import { defenseRelics, defenseStages } from "../defense/catalog";
import type { DefenseRun, DefenseState } from "../defense/types";
import type { AdventureState, BattleReport } from "../adventure/types";
import DefenseGame from "./DefenseGame";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function battle(phase: DefenseRun["phase"] = "prepare"): DefenseRun {
  return {
    id: 1,
    stage: 1,
    phase,
    wave: phase === "camp" ? 3 : 1,
    tick: 0,
    waveTick: 0,
    spawned: 0,
    coins: 220,
    energy: 6,
    hp: 80,
    maxHp: 100,
    board: [null, null, null, null, null, null],
    enemies: [],
    effects: [],
    relics: [],
    offered: [],
    rng: 2,
    nextId: 1,
    kills: 0,
    commands: { strike: 0, freeze: 0, repair: 0, supply: 0 },
    castAt: -2,
    rewarded: false,
    captain: "ranger",
    difficulty: "story",
    stats: {
      damageByHero: { ranger: 0, mage: 0, frost: 0 },
      leaksByLane: [0, 0, 0],
      summons: 0,
      merges: 0,
      clearedWaves: 0,
    },
  };
}
function mount(
  state: DefenseState = createInitialDefense(),
  adventure = createInitialAdventure(),
  extra: Record<string, unknown> = {},
) {
  const action = vi.fn().mockResolvedValue(true),
    close = vi.fn(),
    pause = vi.fn(),
    encounter = vi.fn(),
    dismiss = vi.fn().mockResolvedValue(true),
    notify = vi.fn();
  const props = {
    state,
    adventure,
    onAction: action,
    onClose: close,
    onPauseChange: pause,
    paused: false,
    onEncounter: encounter,
    onGuideDismiss: dismiss,
    notify,
    ...extra,
  };
  return {
    ...render(<DefenseGame {...props} />),
    props,
    action,
    close,
    pause,
    encounter,
    dismiss,
    notify,
  };
}
const report: BattleReport = {
  runId: 9,
  stage: 1,
  captain: "mage",
  difficulty: "story",
  day: "2026-10-28",
  outcome: "victory",
  waves: 5,
  hp: 70,
  maxHp: 100,
  leaksByLane: [1, 0, 0],
  damageByHero: { ranger: 20, mage: 100, frost: 15 },
  relics: ["ember"],
  commands: { strike: 1, freeze: 0, repair: 1, supply: 2 },
};

describe("a connected defense product", () => {
  it("lets a learner compare three actual captains and expedition difficulties", () => {
    mount();
    expect(screen.getByRole("group", { name: "选择远征队长" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /选择队长：/ })).toHaveLength(
      3,
    );
    expect(
      screen.getAllByRole("button", { name: /选择远征难度：/ }),
    ).toHaveLength(3);
  });
  it("starts the chosen captain instead of silently falling back to the tutorial roster", async () => {
    const { action } = mount();
    fireEvent.click(screen.getByRole("button", { name: "选择队长：焰星队长" }));
    fireEvent.click(
      screen.getByRole("button", { name: "开始第1关：晨光草原" }),
    );
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "start",
      stage: 1,
      captain: "mage",
    });
  });
  it("locks veteran expeditions until their story victory and explains why", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "选择远征难度：进阶" }));
    expect(
      screen
        .getByRole("button", { name: "开始第1关：晨光草原" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getAllByText("先完成本关故事难度").length).toBeGreaterThan(0);
  });
  it("unlocks a proven veteran stage and sends the real difficulty", async () => {
    const state = {
      ...createInitialDefense(),
      cleared: [1],
      best: { "1": 80 },
      stars: { "1:story": 2 },
    };
    const { action } = mount(state);
    fireEvent.click(screen.getByRole("button", { name: "选择远征难度：进阶" }));
    fireEvent.click(
      screen.getByRole("button", { name: "开始第1关：晨光草原" }),
    );
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "start",
      stage: 1,
      difficulty: "veteran",
    });
  });
  it("shows earned stars from the selected mode, not generic completion", () => {
    mount({
      ...createInitialDefense(),
      cleared: [1],
      best: { "1": 80 },
      stars: { "1:story": 2 },
    });
    expect(screen.getByLabelText("第1关故事星级：2星")).toBeTruthy();
  });
  it("opens a living camp encounter with the frozen expedition context", () => {
    const { encounter, action } = mount({
      ...createInitialDefense(),
      run: battle("camp"),
    });
    expect(screen.getByRole("region", { name: "远征营地" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "与营地伙伴交谈" }));
    expect(encounter).toHaveBeenCalledWith({ runId: 1, campWave: 3, stage: 1 });
    expect(action).not.toHaveBeenCalled();
  });
  it("can decline camp supplies without pretending to practice English", async () => {
    const { action } = mount({
      ...createInitialDefense(),
      run: battle("camp"),
    });
    fireEvent.click(screen.getByRole("button", { name: "跳过这次营地" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "camp", runId: 1 });
  });
  it("makes all three possible supplies and their resource effects clear", () => {
    mount({ ...createInitialDefense(), run: battle("camp") });
    const camp = screen.getByRole("region", { name: "远征营地" });
    expect(within(camp).getByText(/60金币/)).toBeTruthy();
    expect(within(camp).getByText(/25生命/)).toBeTruthy();
    expect(within(camp).getByText(/3能量/)).toBeTruthy();
  });
  it("honestly disables dialogue when the integration is unavailable", () => {
    mount(
      { ...createInitialDefense(), run: battle("camp") },
      createInitialAdventure(),
      { onEncounter: undefined },
    );
    expect(
      screen
        .getByRole("button", { name: "与营地伙伴交谈" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText(/对话暂时无法打开/)).toBeTruthy();
  });
  it("treats the camp as unfinished when replacing an expedition", () => {
    const { action } = mount({
      ...createInitialDefense(),
      run: battle("camp"),
    });
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    fireEvent.click(
      screen.getByRole("button", { name: "开始第1关：晨光草原" }),
    );
    expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
  it("keeps the lower dialog inert and leaves escape to the foreground encounter", () => {
    const { close, container } = mount(
      { ...createInitialDefense(), run: battle("camp") },
      createInitialAdventure(),
      { suspended: true },
    );
    expect(
      container.querySelector(".defense-game")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(
      container.querySelector(".defense-game")?.hasAttribute("inert"),
    ).toBe(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).not.toHaveBeenCalled();
  });
  it("guides actual first actions instead of granting steps from a next button", () => {
    mount({ ...createInitialDefense(), run: battle() });
    const guide = screen.getByRole("region", { name: "首次远征引导" });
    expect(within(guide).getByText(/先召唤两名英雄/)).toBeTruthy();
    expect(within(guide).queryByRole("button", { name: "下一步" })).toBeNull();
  });
  it("advances the instruction from saved gameplay evidence", () => {
    mount(
      { ...createInitialDefense(), run: battle() },
      { ...createInitialAdventure(), guideSteps: ["summon"] },
    );
    expect(
      screen.getByRole("region", { name: "首次远征引导" }).textContent,
    ).toContain("合成");
  });
  it("lets a learner skip the guide through a saved preference", async () => {
    const { dismiss } = mount({ ...createInitialDefense(), run: battle() });
    fireEvent.click(screen.getByRole("button", { name: "暂时收起引导" }));
    await act(async () => {});
    expect(dismiss).toHaveBeenCalledWith(true);
  });
  it("can restore a dismissed guide from the expedition", async () => {
    const { dismiss } = mount(
      { ...createInitialDefense(), run: battle() },
      { ...createInitialAdventure(), guideDismissed: true },
    );
    expect(screen.queryByRole("region", { name: "首次远征引导" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新查看引导" }));
    await act(async () => {});
    expect(dismiss).toHaveBeenCalledWith(false);
  });
  it("can revisit all instructions after the five real actions are already complete", async () => {
    mount(
      { ...createInitialDefense(), run: battle() },
      {
        ...createInitialAdventure(),
        guideSteps: ["summon", "merge", "wave", "command", "camp"],
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "重新查看引导" }));
    await act(async () => {});
    expect(screen.getByRole("region", { name: "远征操作手册" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "远征操作手册" }).textContent,
    ).toContain("先召唤两名英雄");
  });
  it("does not claim a guide preference was saved when the write failed", async () => {
    const { dismiss } = mount(
      { ...createInitialDefense(), run: battle() },
      createInitialAdventure(),
      { onGuideDismiss: vi.fn().mockResolvedValue(false) },
    );
    fireEvent.click(screen.getByRole("button", { name: "暂时收起引导" }));
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain("还没有保存");
    expect(screen.getByRole("region", { name: "首次远征引导" })).toBeTruthy();
  });
  it("wraps focus from the visible guide summary and ignores buttons inside a closed details", () => {
    mount({ ...createInitialDefense(), run: battle("battle") });
    const summary = screen.getByText(/玩法与指令说明/);
    summary.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "返回星球大厅" }),
    );
  });
  it("recaptures keyboard focus after a selected stage button is replaced by the battlefield", () => {
    mount({ ...createInitialDefense(), run: battle("battle") });
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "返回星球大厅" }),
    );
  });
  it("keeps the selected captain and difficulty through an explicit replacement confirmation", async () => {
    const { action } = mount({
      ...createInitialDefense(),
      cleared: [1],
      best: { "1": 80 },
      stars: { "1:story": 2 },
      run: battle(),
    });
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    fireEvent.click(screen.getByRole("button", { name: "选择队长：焰星队长" }));
    fireEvent.click(screen.getByRole("button", { name: "选择远征难度：进阶" }));
    fireEvent.click(
      screen.getByRole("button", { name: "开始第1关：晨光草原" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "确认替换并出发" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "start",
      stage: 1,
      captain: "mage",
      difficulty: "veteran",
      replace: true,
    });
  });
  it("retries a completed run with the same chosen strategy", async () => {
    const run = battle("victory");
    run.captain = "frost";
    run.difficulty = "veteran";
    const { action } = mount({
      ...createInitialDefense(),
      cleared: [1],
      best: { "1": 80 },
      stars: { "1:story": 3, "1:veteran": 1 },
      run,
    });
    fireEvent.click(screen.getByRole("button", { name: "重新挑战本关" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "start",
      stage: 1,
      captain: "frost",
      difficulty: "veteran",
    });
  });
  it("only shows stored battle reports, with real captain and outcome", () => {
    mount(createInitialDefense(), {
      ...createInitialAdventure(),
      reports: [report],
    });
    fireEvent.click(screen.getByText(/远征战报/));
    const journal = screen.getByRole("region", { name: "远征战报记录" });
    expect(journal.textContent).toContain("2026-10-28");
    expect(journal.textContent).toContain("70 / 100");
    expect(journal.textContent).toContain("胜利");
  });
  it("explains an empty journal instead of inventing achievements", () => {
    mount();
    fireEvent.click(screen.getByText(/远征战报/));
    expect(
      screen.getByText("还没有战报。完成一次远征后，这里会保存真实记录。"),
    ).toBeTruthy();
  });
  it("keeps undiscovered relics visibly unearned", () => {
    mount();
    fireEvent.click(screen.getByText(/遗物发现图鉴/));
    const collection = screen.getByRole("region", { name: "遗物发现记录" });
    expect(within(collection).getAllByText("尚未发现")).toHaveLength(12);
  });
  it("reveals only relics that this learner actually selected", () => {
    mount({ ...createInitialDefense(), discoveries: ["rapid"] });
    fireEvent.click(screen.getByText(/遗物发现图鉴/));
    expect(
      screen.getByRole("region", { name: "遗物发现记录" }).textContent,
    ).toContain(defenseRelics[0].description);
    expect(
      within(screen.getByRole("region", { name: "遗物发现记录" })).getAllByText(
        "尚未发现",
      ),
    ).toHaveLength(11);
  });
  it("uses actual lane leaks and class damage to explain a loss", () => {
    const run = battle("defeat");
    run.hp = 0;
    run.stats = {
      ...run.stats,
      leaksByLane: [0, 3, 1],
      damageByHero: { ranger: 100, mage: 20, frost: 8 },
    };
    mount({ ...createInitialDefense(), run });
    const facts = screen.getByRole("region", { name: "本局战斗复盘" });
    expect(facts.textContent).toContain("第2路");
    expect(facts.textContent).toContain("3");
    expect(facts.textContent).toContain("100");
  });
  it("does not fabricate a damage share before anyone attacked", () => {
    mount({ ...createInitialDefense(), run: battle("defeat") });
    expect(
      screen.getByRole("region", { name: "本局战斗复盘" }).textContent,
    ).toContain("尚无英雄伤害记录");
  });
  it("shows the concrete expedition rule before the player commits to a wave", () => {
    mount({ ...createInitialDefense(), run: battle() });
    expect(screen.getByRole("region", { name: "本关敌情" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "本关敌情" }).textContent,
    ).toContain("11名敌人");
  });
  it("makes the actual armored-boss protection window visible on the field", () => {
    const run = battle("battle");
    run.stage = 2;
    run.wave = 5;
    run.enemies = [
      {
        id: 10,
        kind: "boss",
        lane: 0,
        position: 300,
        hp: 200,
        maxHp: 300,
        slowUntil: 0,
        burnUntil: 0,
      },
    ];
    mount({ ...createInitialDefense(), run });
    expect(screen.getByLabelText("首领状态：护壳开启")).toBeTruthy();
  });
});
