import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import HarborChapter from "./HarborChapter";
import { applyHarborAction, createHarborState } from "./engine";
vi.mock("../components/ui", () => ({ speak: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const initial = () =>
  applyHarborAction(createHarborState(), { type: "start" }, "2026-10-29");
const props = {
  onAction: vi.fn().mockResolvedValue(true),
  onExit: vi.fn(),
  notify: vi.fn(),
};
it("starts with one clear chapter action, no configuration", () => {
  render(<HarborChapter {...props} />);
  expect(screen.getByRole("button", { name: "开始海港灯塔" })).toBeTruthy();
  expect(screen.queryByText("选择难度")).toBeNull();
});
it("lets a learner listen and choose quantities without needing a microphone", () => {
  render(<HarborChapter {...props} state={initial()} />);
  expect(screen.getByRole("button", { name: "重听伙伴的需求" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "领取维修任务" }));
  expect(props.onAction).toHaveBeenCalledWith({
    type: "briefing",
    runId: 1,
    quantity: 2,
    gate: "left",
  });
});
it("shows actual repair result and all three distinct equipment tradeoffs", () => {
  let state = initial();
  state = applyHarborAction(state, {
    type: "briefing",
    runId: 1,
    quantity: 2,
    gate: "left",
  });
  state = applyHarborAction(state, {
    type: "order",
    runId: 1,
    value: "I'd like two repair kits, please.",
  });
  state = applyHarborAction(state, { type: "deliver", runId: 1, gate: "left" });
  render(<HarborChapter {...props} state={state} />);
  expect(screen.getByText(/恢复了30点生命/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "装备分裂箭" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "装备灼烧火种" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "装备连锁寒冰" })).toBeTruthy();
});
it("pauses a running battle on blur and requires manual resume", () => {
  let state = initial();
  state = {
    ...state,
    run: { ...state.run!, phase: "battle", equipment: "burn" },
  };
  render(<HarborChapter {...props} state={state} />);
  fireEvent.blur(window);
  expect(screen.getByRole("button", { name: "继续守卫灯塔" })).toBeTruthy();
});
it("traps focus in its modal and restores the initiating control", () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  const { unmount } = render(<HarborChapter {...props} />);
  expect(document.activeElement).toBe(
    screen.getByRole("dialog", { name: "海港灯塔" }),
  );
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: "保存并退出海港灯塔" }),
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(props.onExit).toHaveBeenCalled();
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});
it("keeps English response editable and supports composing an order", () => {
  let state = initial();
  state = applyHarborAction(state, {
    type: "briefing",
    runId: 1,
    quantity: 2,
    gate: "left",
  });
  render(<HarborChapter {...props} state={state} />);
  for (const name of ["I'd like", "two", "repair kits,", "please."])
    fireEvent.click(screen.getByRole("button", { name }));
  fireEvent.click(screen.getByRole("button", { name: "回应伙伴" }));
  expect(props.onAction).toHaveBeenCalledWith({
    type: "order",
    runId: 1,
    value: "I'd like two repair kits, please.",
  });
});
it("uses actual enemy kinds and only emits projectiles for actual effects", () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "battle",
    equipment: "chain",
    enemies: [
      {
        id: 1,
        lane: 0,
        kind: "armored",
        hp: 50,
        maxHp: 110,
        position: 400,
        burn: 0,
        slow: 3,
      },
    ],
    effects: [
      { id: 20, lane: 0, position: 400, kind: "ice", source: 2, damage: 4 },
    ],
  };
  const { container } = render(<HarborChapter {...props} state={state} />);
  expect(container.querySelector(".defense-art-enemy-armored")).toBeTruthy();
  expect(
    Number(container.querySelector(".harbor-trail-ice")?.getAttribute("y2")),
  ).toBeCloseTo(117.6);
});
it("does not queue ticks while the previous tick is still being saved", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const state = initial();
  state.run = { ...state.run!, phase: "battle", equipment: "chain" };
  let resolve!: (v: boolean) => void;
  const action = vi.fn().mockImplementation(
    () =>
      new Promise<boolean>((r) => {
        resolve = r;
      }),
  );
  render(<HarborChapter {...props} onAction={action} state={state} />);
  await act(async () => {
    vi.advanceTimersByTime(2500);
  });
  expect(action).toHaveBeenCalledTimes(1);
  expect(action).toHaveBeenCalledWith({ type: "tick", runId: 1, tick: 0 });
  await act(async () => {
    resolve(true);
  });
  fireEvent.blur(window);
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(action).toHaveBeenCalledTimes(1);
});
it("stops a battle immediately after a rejected save", async () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const state = initial();
  state.run = { ...state.run!, phase: "battle", equipment: "chain" };
  const action = vi.fn().mockResolvedValue(false);
  render(<HarborChapter {...props} onAction={action} state={state} />);
  await act(async () => {
    vi.advanceTimersByTime(500);
  });
  expect(screen.getByRole("button", { name: "继续守卫灯塔" })).toBeTruthy();
  await act(async () => {
    vi.advanceTimersByTime(5000);
  });
  expect(action).toHaveBeenCalledTimes(1);
});
it("lets a player correct the destination and ask for help", () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "delivery",
    order: "I'd like two repair kits, please.",
  };
  const action = vi.fn().mockResolvedValue(true);
  render(<HarborChapter {...props} onAction={action} state={state} />);
  fireEvent.click(screen.getByRole("button", { name: /Right gate/ }));
  expect(action).toHaveBeenCalledWith({
    type: "deliver",
    runId: 1,
    gate: "right",
  });
});
it("shows a real battle outcome then lets the learner compose its recall response", () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "debrief",
    outcome: "victory",
    equipment: "burn",
    hp: 64,
    defeated: 21,
  };
  render(<HarborChapter {...props} state={state} />);
  expect(screen.getByText("海港的灯，还亮着。")).toBeTruthy();
  expect(screen.getByLabelText("战后英语回应")).toBeTruthy();
  expect(screen.getByRole("button", { name: "repair kits" })).toBeTruthy();
});
it("requires the final explicit action before the next chapter can start", () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "debrief",
    outcome: "victory",
    equipment: "burn",
    answer: "Two repair kits for the left gate.",
  };
  render(<HarborChapter {...props} state={state} />);
  expect(screen.getByRole("button", { name: "收好这段旅程" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "再走一段新旅程" })).toBeNull();
});
it("can begin and replay a changed request, with explicit listening support", async () => {
  const action = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<HarborChapter {...props} onAction={action} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "开始海港灯塔" }));
  });
  expect(action).toHaveBeenCalledWith({ type: "start" });
  const state = initial();
  state.run = { ...state.run!, phase: "complete", outcome: "victory" };
  state.history = [
    {
      runId: 1,
      day: "2026-10-29",
      quantity: 2,
      gate: "left",
      equipment: "chain",
      outcome: "victory",
      hp: 100,
      assisted: false,
      spoken: true,
    },
  ];
  rerender(<HarborChapter {...props} onAction={action} state={state} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "再走一段新旅程" }));
  });
  rerender(<HarborChapter {...props} onAction={action} state={initial()} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "需要一点帮助" }));
  });
  expect(screen.getByText(/左门需要 2/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "重听伙伴的需求" }));
  fireEvent.click(screen.getByRole("button", { name: "增加维修包" }));
  fireEvent.click(screen.getByRole("button", { name: "减少维修包" }));
  fireEvent.click(screen.getByRole("button", { name: "Right gate" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "领取维修任务" }));
  });
  expect(action).toHaveBeenCalledWith({
    type: "briefing",
    runId: 1,
    quantity: 2,
    gate: "right",
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "收起中文与参考" }));
  });
});
it("supports a custom typed response, help and rewriting", async () => {
  const state = initial();
  state.run = { ...state.run!, phase: "order" };
  const action = vi.fn().mockResolvedValue(true);
  render(<HarborChapter {...props} state={state} onAction={action} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "需要一点帮助" }));
  });
  fireEvent.click(screen.getByRole("button", { name: "听参考句" }));
  fireEvent.click(screen.getByRole("button", { name: "听对方说" }));
  fireEvent.click(screen.getByRole("button", { name: "自己输入" }));
  fireEvent.change(screen.getByLabelText("采购英语回应"), {
    target: { value: "Can I have two repair kits, please?" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "回应伙伴" }));
  });
  expect(action).toHaveBeenCalledWith({
    type: "order",
    runId: 1,
    value: "Can I have two repair kits, please?",
  });
  fireEvent.click(screen.getByRole("button", { name: "重新组织" }));
  fireEvent.click(screen.getByRole("button", { name: "使用词块" }));
  expect(
    (screen.getByLabelText("采购英语回应") as HTMLTextAreaElement).value,
  ).toBe("");
});
it("selects equipment and can target, cast, swap and pause during combat", async () => {
  const state = initial();
  state.run = { ...state.run!, phase: "equipment" };
  const action = vi.fn().mockResolvedValue(true);
  const { rerender } = render(
    <HarborChapter {...props} state={state} onAction={action} />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "装备连锁寒冰" }));
  });
  expect(action).toHaveBeenCalledWith({
    type: "equip",
    runId: 1,
    equipment: "chain",
  });
  state.run = {
    ...state.run!,
    phase: "battle",
    equipment: "burn",
    tick: 8,
    energy: 4,
    wave: 3,
    enemies: [
      {
        id: 1,
        lane: 2,
        kind: "armored",
        position: 200,
        hp: 110,
        maxHp: 110,
        burn: 2,
        slow: 0,
      },
    ],
    effects: [],
  };
  rerender(<HarborChapter {...props} state={state} onAction={action} />);
  fireEvent.click(screen.getByRole("button", { name: "瞄准第3路" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /施放/ }));
  });
  expect(action).toHaveBeenCalledWith({ type: "cast", runId: 1, lane: 2 });
  fireEvent.click(screen.getByRole("button", { name: "第1路游侠" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "第2路法师" }));
  });
  expect(action).toHaveBeenCalledWith({
    type: "move",
    runId: 1,
    from: 0,
    to: 1,
  });
  fireEvent.click(screen.getByRole("button", { name: "暂停守卫灯塔" }));
  fireEvent.click(screen.getByRole("button", { name: "继续守卫灯塔" }));
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "保存并退出海港灯塔" }));
  });
  expect(props.onExit).toHaveBeenCalled();
});
it("can record a completed reply as self reported speech and finish", async () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "debrief",
    outcome: "victory",
    equipment: "burn",
    answer: "Two repair kits for the left gate.",
  };
  const action = vi.fn().mockResolvedValue(true);
  render(<HarborChapter {...props} state={state} onAction={action} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("checkbox", { name: /我已自己开口/ }));
  });
  expect(action).toHaveBeenCalledWith({
    type: "spoken",
    runId: 1,
    value: true,
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "收好这段旅程" }));
  });
  expect(action).toHaveBeenCalledWith({ type: "finish", runId: 1 });
});
it("surfaces thrown persistence errors without advancing the session", async () => {
  const notify = vi.fn();
  render(
    <HarborChapter
      {...props}
      notify={notify}
      onAction={vi.fn().mockRejectedValue(new Error("quota"))}
      state={initial()}
    />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "领取维修任务" }));
  });
  expect(notify).toHaveBeenCalledWith("这一步尚未保存，请稍后重试。");
  expect(screen.getByText("海雾来了，先修好防线。")).toBeTruthy();
});

it("lets a defeated player retry immediately without an English response", async () => {
  const state = initial();
  state.run = {
    ...state.run!,
    phase: "debrief",
    outcome: "defeat",
    equipment: "burn",
    hp: 0,
  };
  const action = vi.fn().mockResolvedValue(true);
  render(<HarborChapter {...props} state={state} onAction={action} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "调整装备再试一次" }));
  });
  expect(action).toHaveBeenCalledWith({ type: "retry", runId: 1 });
});
