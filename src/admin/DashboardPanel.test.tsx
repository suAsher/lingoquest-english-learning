import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPanel, { type Dashboard } from "./DashboardPanel";
import { ticksOf } from "./TrendChart";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const days = Array.from({ length: 30 }, (_, index) => ({
  day: `2026-12-${String(index + 1).padStart(2, "0")}`,
  count: index === 29 ? 2 : 0,
  joined: index === 28 ? 5 : 0,
}));
const data: Dashboard = {
  today: "2026-12-30",
  users: 19,
  practised: { today: 1, week: 4, before: 2 },
  joined: { week: 15, before: 1 },
  totals: { days: 12, words: 75, episodes: 13, texts: 6, questions: 25 },
  funnel: { joined: 20, practised: 5, returned: 3, week: 4 },
  using: { words: 5, episodes: 4, texts: 2, questions: 0 },
  days,
  people: [
    { name: "小林", account: "wx_abcd2345", days: 3, recent: ["2026-12-30"] },
  ],
  feed: [
    {
      at: new Date().toISOString(),
      kind: "sync",
      name: "小林",
      account: "wx_abcd2345",
    },
  ],
  systemHealth: { checkedAt: new Date().toISOString(), ok: true, problems: "" },
  ai: { used: 1_700_000, limit: 2_000_000 },
};
const setup = (api = vi.fn(async (_path: string) => data as unknown)) => {
  const onUser = vi.fn();
  render(<DashboardPanel api={api} revision={0} onUser={onUser} />);
  return { api, onUser };
};

describe("dashboard", () => {
  it("shows what changed, what is used and who practised", async () => {
    const { onUser } = setup();
    expect(await screen.findByText("▲ 比前 7 天多 2 人")).toBeTruthy();
    expect(screen.getByTitle("练过：5 人，占注册用户 25%")).toBeTruthy();
    expect(screen.getByTitle("听力：4 人，占练过的人 80%")).toBeTruthy();
    expect(screen.getByText("✓ 运行正常")).toBeTruthy();
    expect(screen.getByText(/上限的 85% · 快用完了/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^小林/ }));
    expect(onUser).toHaveBeenCalledWith("wx_abcd2345");
  });
  it("reads the trend day by day from the keyboard and as a table", async () => {
    setup();
    const plot = await screen.findByRole("group", { name: /左右方向键/ });
    fireEvent.focus(plot);
    expect(plot.textContent).toContain("12 月 30 日");
    fireEvent.keyDown(plot, { key: "ArrowLeft" });
    expect(plot.querySelector(".board-tip")!.textContent).toBe(
      "12 月 29 日0 练过5 新注册",
    );
    expect(screen.getAllByRole("row", { hidden: true })).toHaveLength(31);
  });
  it("counts whole people on the axis", () => {
    expect(ticksOf(0)).toEqual([0, 1, 2]);
    expect(ticksOf(5)).toEqual([0, 2, 4, 6]);
    expect(ticksOf(6)).toEqual([0, 2, 4, 6]);
  });
  it("keeps the last numbers when an update fails, and stops when nobody is there", async () => {
    vi.useFakeTimers();
    let fail = false;
    const { api } = setup(
      vi.fn(async (_path: string) => {
        if (fail) throw new Error("暂时离线");
        return data as unknown;
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(10));
    fail = true;
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText("更新失败：暂时离线")).toBeTruthy();
    expect(screen.getByText("近 30 天趋势")).toBeTruthy();
    fail = false;
    await act(() => vi.advanceTimersByTimeAsync(25 * 60_000));
    const calls = api.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(10 * 60_000));
    expect(api.mock.calls.length).toBe(calls);
    expect(screen.getByText("很久没有操作，已暂停更新")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "继续更新" }));
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(api.mock.calls.length).toBe(calls + 1);
  });
});
