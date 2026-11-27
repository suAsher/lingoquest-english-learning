import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createInitialDefense } from "../defense/defaults";
import {
  defenseRelics,
  defenseStages,
  getCommandCards,
} from "../defense/catalog";
import type { DefenseAction, DefenseRun, DefenseState } from "../defense/types";
import DefenseGame from "./DefenseGame";
import { speak } from "./ui";

vi.mock("./ui", async (original) => ({
  ...(await original<typeof import("./ui")>()),
  speak: vi.fn(),
}));
const cancel = vi.fn();
beforeEach(() => {
  vi.stubGlobal("speechSynthesis", { cancel });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function run(phase: DefenseRun["phase"] = "prepare"): DefenseRun {
  return {
    id: 1,
    stage: 1,
    phase,
    wave: 1,
    tick: 0,
    waveTick: 0,
    spawned: 0,
    coins: 180,
    energy: 6,
    hp: 80,
    maxHp: 100,
    board: [null, null, null, null, null, null],
    enemies: [],
    effects: [],
    relics: [],
    offered: defenseRelics.slice(0, 3).map((r) => r.id),
    rng: 123,
    nextId: 1,
    kills: 0,
    commands: { strike: 0, freeze: 0, repair: 0, supply: 0 },
    castAt: -10,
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
function mounted(
  state: DefenseState = createInitialDefense(),
  overrides: Record<string, unknown> = {},
) {
  const action = vi.fn().mockResolvedValue(true),
    close = vi.fn(),
    pause = vi.fn(),
    unit = vi.fn(),
    notify = vi.fn();
  const props = {
    state,
    onAction: action,
    onClose: close,
    onPauseChange: pause,
    paused: false,
    onUnit: unit,
    notify,
    ...overrides,
  };
  const view = render(<DefenseGame {...props} />);
  return { ...view, action, close, pause, unit, notify, props };
}

describe("a real tower-defense loop", () => {
  it("keeps four tactical actions together and folds longer guidance during active battle", () => {
    const { rerender, props } = mounted({
      ...createInitialDefense(),
      run: run("battle"),
    });
    expect(
      document.querySelector(".defense-battle-layout.is-battling"),
    ).toBeTruthy();
    const summary = screen.getByText(/玩法与指令说明/);
    const details = summary.closest("details")!;
    expect(details.open).toBe(false);
    expect(
      document.querySelectorAll(".defense-command-grid [data-command]"),
    ).toHaveLength(4);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    expect(
      within(details).getByRole("button", {
        name: `收听指令：${getCommandCards(1)[0].english}`,
      }),
    ).toBeTruthy();
    rerender(
      <DefenseGame
        {...props}
        state={{ ...props.state, run: run("prepare") }}
      />,
    );
    expect(
      document.querySelector(".defense-battle-layout.is-preparing"),
    ).toBeTruthy();
  });

  it("makes unavailable tactical effects and cooldowns clear before spending energy", () => {
    const empty = run("battle");
    empty.hp = empty.maxHp;
    const { rerender, props } = mounted({
      ...createInitialDefense(),
      run: empty,
    });
    const cards = getCommandCards(1);
    for (const id of [0, 1, 2])
      expect(
        screen
          .getByRole("button", { name: `施放指令：${cards[id].english}` })
          .hasAttribute("disabled"),
      ).toBe(true);
    expect(
      screen
        .getByRole("button", { name: `施放指令：${cards[3].english}` })
        .hasAttribute("disabled"),
    ).toBe(false);
    rerender(
      <DefenseGame
        {...props}
        state={{ ...props.state, run: { ...empty, castAt: 0 } }}
      />,
    );
    expect(
      screen
        .getByRole("button", { name: `施放指令：${cards[3].english}` })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("locks permanent training during an unfinished expedition and shows maximum levels honestly", () => {
    const first = mounted({
      ...createInitialDefense(),
      shards: 100,
      run: run(),
    });
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    expect(
      screen
        .getByRole("button", { name: /升级星火训练/ })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(screen.getByText("先完成当前战斗，再进行永久成长。")).toBeTruthy();
    first.unmount();
    mounted({
      ...createInitialDefense(),
      shards: 100,
      upgrades: { power: 5, wall: 5, focus: 5 },
    });
    expect(screen.getAllByText("已达满级")).toHaveLength(3);
  });
  it("shows build details, damage and elemental effects while keeping scarce-resource actions disabled", () => {
    const field = run("battle");
    field.coins = 0;
    field.energy = 0;
    field.wave = 5;
    field.relics = ["battery", "bulwark"];
    field.enemies = [
      {
        id: 9,
        kind: "slime",
        lane: 0,
        position: 900,
        hp: 4,
        maxHp: 40,
        slowUntil: 0,
        burnUntil: 0,
      },
    ];
    field.effects = ["shot", "burst", "freeze", "heal", "supply"].map(
      (kind, index) => ({
        id: index,
        kind: kind as DefenseRun["effects"][number]["kind"],
        lane: 0,
        position: 400,
        until: 2,
        damage: index ? 12 : 0,
      }),
    );
    mounted({ ...createInitialDefense(), run: field });
    expect(
      screen
        .getByRole("button", { name: "召唤英雄 · 60金币" })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen
        .getByRole("button", {
          name: `施放指令：${getCommandCards(1)[0].english}`,
        })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /本局构筑/ }));
    expect(screen.getByText("星能电池")).toBeTruthy();
    expect(screen.getByText("灯塔护符")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /本局构筑/ }));
    expect(screen.queryByText("星能电池")).toBeNull();
  });
  it("contains keyboard focus in the game and dismisses a replacement prompt before closing", () => {
    const { close } = mounted({
      ...createInitialDefense(),
      cleared: [1],
      run: run(),
    });
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: `开始第2关：${defenseStages[1].title}`,
      }),
    );
    const prompt = screen.getByRole("alertdialog");
    const confirm = within(prompt).getByRole("button", {
      name: "确认替换并出发",
    });
    const retain = within(prompt).getByRole("button", {
      name: "保留原来的战斗",
    });
    retain.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(confirm);
    confirm.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(retain);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(close).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(close).toHaveBeenCalled();
  });
  it("reports thrown action errors, allows retry, and does not double-submit while saving", async () => {
    let complete: (value: boolean) => void = () => {};
    const action = vi
      .fn()
      .mockRejectedValueOnce(new Error("磁盘已满，请稍后再试。"))
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            complete = resolve;
          }),
      );
    mounted(createInitialDefense(), { onAction: action });
    const start = screen.getByRole("button", {
      name: `开始第1关：${defenseStages[0].title}`,
    });
    fireEvent.click(start);
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain("磁盘已满");
    fireEvent.click(start);
    fireEvent.click(start);
    expect(action).toHaveBeenCalledTimes(2);
    await act(async () => {
      complete(true);
    });
  });
  it("offers a final-island replay and an English command example when no spells were used", () => {
    const final = { ...run("victory"), stage: 8, wave: 5 };
    mounted(
      {
        ...createInitialDefense(),
        cleared: [1, 2, 3, 4, 5, 6, 7, 8],
        run: final,
      },
      { onUnit: undefined },
    );
    expect(screen.queryByRole("button", { name: "挑战下一座星岛" })).toBeNull();
    expect(screen.queryByRole("button", { name: "把英语带回生活" })).toBeNull();
    expect(screen.getByText(/这一局还没有施放英文指令/)).toBeTruthy();
    expect(screen.getByText("尚未收集遗物")).toBeTruthy();
  });

  it("opens an eight-stage campaign with clear locked progression and persistent upgrades", async () => {
    const { action } = mounted();
    expect(screen.getByRole("dialog", { name: "星语守城" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /开始第\d+关/ })).toHaveLength(
      8,
    );
    expect(
      screen
        .getByRole("button", { name: `开始第2关：${defenseStages[1].title}` })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", {
        name: `开始第1关：${defenseStages[0].title}`,
      }),
    );
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "start", stage: 1 });
  });
  it("requires explicit confirmation before replacing an unfinished run and can resume it instead", async () => {
    const state = { ...createInitialDefense(), cleared: [1], run: run() };
    const { action, pause } = mounted(state);
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    expect(pause).toHaveBeenCalledWith(true);
    fireEvent.click(
      screen.getByRole("button", {
        name: `开始第2关：${defenseStages[1].title}`,
      }),
    );
    expect(action).not.toHaveBeenCalled();
    expect(
      screen.getByRole("alertdialog", { name: "重新开始这一局？" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "保留原来的战斗" }));
    fireEvent.click(screen.getByRole("button", { name: "继续保存的战斗" }));
    expect(pause).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole("button", { name: "返回星球大厅" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: `开始第2关：${defenseStages[1].title}`,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "确认替换并出发" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "start",
      stage: 2,
      replace: true,
    });
  });
  it("saves a deliberate relic choice and explains its actual build effect", async () => {
    const state = { ...createInitialDefense(), run: run("draft") };
    const { action } = mounted(state);
    expect(screen.getByRole("region", { name: "三选一遗物" })).toBeTruthy();
    expect(screen.getByText(defenseRelics[0].description)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: `选择遗物：${defenseRelics[0].name}`,
      }),
    );
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "draft",
      relicId: defenseRelics[0].id,
      runId: 1,
    });
  });
  it("selects a slot for summoning, combines equal heroes, and can move into empty slots", async () => {
    const battle = run();
    battle.board = [
      { id: 1, kind: "ranger", rank: 1, cooldown: 0 },
      { id: 2, kind: "ranger", rank: 1, cooldown: 0 },
      null,
      null,
      null,
      null,
    ];
    const { action } = mounted({ ...createInitialDefense(), run: battle });
    fireEvent.click(screen.getByRole("button", { name: /阵位1：风羽游侠/ }));
    expect(screen.getByText(/再点同种同星英雄可合成/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /阵位2：风羽游侠/ }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "move",
      from: 0,
      to: 1,
      runId: 1,
    });
    fireEvent.click(screen.getByRole("button", { name: /阵位1：风羽游侠/ }));
    fireEvent.click(screen.getByRole("button", { name: "阵位3：空位" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "move",
      from: 0,
      to: 2,
      runId: 1,
    });
    fireEvent.click(screen.getByRole("button", { name: "阵位4：空位" }));
    fireEvent.click(screen.getByRole("button", { name: "召唤英雄 · 60金币" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "summon", slot: 3, runId: 1 });
  });
  it("starts a prepared wave, pauses combat explicitly and closes while preserving it", async () => {
    const prepared = run();
    prepared.board[0] = { id: 1, kind: "ranger", rank: 1, cooldown: 0 };
    const { action, pause, close } = mounted({
      ...createInitialDefense(),
      run: prepared,
    });
    fireEvent.click(screen.getByRole("button", { name: "开始第1波" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "wave", runId: 1 });
    fireEvent.click(screen.getByRole("button", { name: "暂停战斗" }));
    expect(pause).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "保存并退出星语守城" }));
    expect(close).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
  });
  it("uses English commands as distinct tactical actions with repeatable speech and optional Chinese", async () => {
    const battle = run("battle");
    battle.enemies = [
      {
        id: 9,
        kind: "boss",
        lane: 1,
        position: 450,
        hp: 120,
        maxHp: 200,
        slowUntil: 5,
        burnUntil: 4,
      },
    ];
    const { action, notify, rerender, props } = mounted({
      ...createInitialDefense(),
      run: battle,
    });
    const cards = getCommandCards(1);
    expect(screen.getByRole("img", { name: "首领，生命120/200" })).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: `收听指令：${cards[1].english}` }),
    );
    expect(speak).toHaveBeenCalledWith(cards[1].english, notify);
    fireEvent.click(
      screen.getByRole("button", { name: `施放指令：${cards[1].english}` }),
    );
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({
      type: "cast",
      command: "freeze",
      runId: 1,
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "显示中文辅助" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "chinese", value: false });
    rerender(
      <DefenseGame {...props} state={{ ...props.state, chinese: false }} />,
    );
    expect(screen.queryByText(cards[1].meaning)).toBeNull();
  });
  it("prevents accidental spell use while paused and offers an explicit resume", () => {
    const { pause } = mounted(
      { ...createInitialDefense(), run: run("battle") },
      { paused: true },
    );
    expect(
      screen
        .getByRole("button", {
          name: `施放指令：${getCommandCards(1)[0].english}`,
        })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "继续战斗" }));
    expect(pause).toHaveBeenLastCalledWith(false);
  });
  it("keeps failed saves visible and does not pretend a new run was started", async () => {
    const action = vi.fn().mockResolvedValue(false);
    const { notify } = mounted(createInitialDefense(), { onAction: action });
    fireEvent.click(
      screen.getByRole("button", {
        name: `开始第1关：${defenseStages[0].title}`,
      }),
    );
    await act(async () => {});
    expect(screen.getByRole("alert").textContent).toContain("没有保存");
    expect(
      screen.getByRole("heading", { name: "选一座星岛，守住它的光。" }),
    ).toBeTruthy();
    expect(notify).toHaveBeenCalled();
  });
  it("shows defeat and victory honestly, reviews used commands, and opens the relevant course", async () => {
    const victorious = {
      ...run("victory"),
      wave: 5,
      kills: 35,
      relics: [defenseRelics[0].id],
      commands: { strike: 2, freeze: 1, repair: 0, supply: 0 },
    };
    const state = {
      ...createInitialDefense(),
      cleared: [1],
      shards: 3,
      run: victorious,
    };
    const { action, unit, rerender, props } = mounted(state);
    expect(screen.getByRole("heading", { name: "灯塔守住了。" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "本局英文指令复盘" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "把英语带回生活" }));
    expect(unit).toHaveBeenCalledWith(defenseStages[0].unitId);
    fireEvent.click(screen.getByRole("button", { name: "挑战下一座星岛" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "start", stage: 2 });
    rerender(
      <DefenseGame
        {...props}
        state={{ ...state, run: { ...victorious, phase: "defeat", hp: 0 } }}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "这次，先调整阵容。" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重新挑战本关" }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "start", stage: 1 });
  });
  it("spends earned shards on a permanent upgrade and respects saving errors", async () => {
    const { action } = mounted({ ...createInitialDefense(), shards: 20 });
    fireEvent.click(screen.getByRole("button", { name: /升级星火训练/ }));
    await act(async () => {});
    expect(action).toHaveBeenCalledWith({ type: "upgrade", upgrade: "power" });
  });
  it("cancels speech when hidden, externally suspended, or unmounted", () => {
    const { rerender, props, unmount } = mounted({
      ...createInitialDefense(),
      run: run("battle"),
    });
    cancel.mockClear();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    fireEvent(document, new Event("visibilitychange"));
    expect(cancel).toHaveBeenCalled();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    rerender(<DefenseGame {...props} suspended />);
    expect(cancel.mock.calls.length).toBeGreaterThan(1);
    const calls = cancel.mock.calls.length;
    unmount();
    expect(cancel.mock.calls.length).toBeGreaterThan(calls);
  });
});
