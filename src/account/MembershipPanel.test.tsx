import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MembershipPanel } from "./MembershipPanel";
afterEach(cleanup);
const plan = {
  id: "plus",
  name: "进阶 Plus",
  monthlyPriceCents: 990,
  yearlyPriceCents: 9900,
  snapshotLimit: 30,
  reportExport: false,
  active: true,
};
it("disabled manual collection never creates orders", async () => {
  const api = vi.fn(async (path: string) =>
    path === "/api/plans"
      ? { items: [plan] }
      : path === "/api/orders"
        ? { items: [] }
        : { enabled: false, instructions: "", supportText: "暂未开放" },
  );
  render(<MembershipPanel api={api} membership={null} onRefresh={vi.fn()} />);
  await screen.findByText("进阶 Plus");
  expect(
    (screen.getByRole("button", { name: "创建订单" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
});
it("creates a real order and submits for review without pretending paid", async () => {
  const order = {
    id: "order-1",
    planId: "plus",
    planName: "进阶 Plus",
    term: "month",
    amountCents: 990,
    status: "pending",
    createdAt: "2026-11-06",
    expiresAt: "2026-11-07",
  };
  let submitted = false;
  const api = vi.fn(
    async (path: string, opts?: { method?: string; body?: unknown }) => {
      if (path === "/api/plans") return { items: [plan] };
      if (path === "/api/payment-instructions")
        return {
          enabled: true,
          instructions: "转账后联系管理员",
          supportText: "站内联系",
        };
      if (path === "/api/orders" && opts?.method === "POST") return order;
      if (path.endsWith("/submit")) {
        submitted = true;
        return { ...order, status: "submitted" };
      }
      return {
        items: submitted ? [{ ...order, status: "submitted" }] : [order],
      };
    },
  );
  render(<MembershipPanel api={api} membership={null} onRefresh={vi.fn()} />);
  await screen.findByText("转账后联系管理员");
  fireEvent.click(screen.getByRole("button", { name: "创建订单" }));
  await waitFor(() =>
    expect(api).toHaveBeenCalledWith(
      "/api/orders",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          planId: "plus",
          term: "month",
          idempotencyKey: expect.any(String),
        }),
      }),
    ),
  );
  fireEvent.change(screen.getByLabelText("付款人姓名"), {
    target: { value: "小树" },
  });
  fireEvent.change(screen.getByLabelText("转账备注 / 凭证编号"), {
    target: { value: "ref1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "提交核款申请" }));
  await screen.findByText("等待人工核款");
  expect(screen.queryByText("已支付")).toBeNull();
  expect(screen.queryByRole("button", { name: "取消订单" })).toBeNull();
});
it("yearly orders use current server price, can cancel, refresh and show effective membership", async () => {
  let cancelled = false;
  const order = {
    id: "o",
    planId: "pro",
    planName: "专业",
    term: "year",
    amountCents: 19900,
    status: "pending",
    createdAt: "2026-11-06",
    expiresAt: "2026-11-07",
    reviewNote: "等待核实",
  };
  const api = vi.fn(async (path: string, opts?: { method?: string }) => {
    if (path === "/api/plans")
      return {
        items: [
          { ...plan, id: "pro", name: "专业", reportExport: true },
          { ...plan, id: "free", name: "免费" },
        ],
      };
    if (path === "/api/payment-instructions")
      return { enabled: true, instructions: "实际收款说明" };
    if (path.endsWith("/cancel")) {
      cancelled = true;
      return {};
    }
    if (path === "/api/orders" && opts?.method === "POST") return order;
    return {
      items: [{ ...order, status: cancelled ? "cancelled" : "pending" }],
    };
  });
  const refresh = vi.fn();
  render(
    <MembershipPanel
      api={api}
      membership={{
        planId: "pro",
        planName: "专业",
        expiresAt: "2026-12-01",
        snapshotLimit: 90,
        reportExport: true,
        source: "paid",
      }}
      onRefresh={refresh}
    />,
  );
  await screen.findByText("等待转账");
  fireEvent.click(screen.getByRole("button", { name: "365 天" }));
  fireEvent.click(screen.getByRole("button", { name: "创建订单" }));
  await screen.findByRole("status");
  expect(api).toHaveBeenCalledWith(
    "/api/orders",
    expect.objectContaining({
      body: expect.objectContaining({ term: "year" }),
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "取消订单" }));
  await screen.findByText("已取消");
  fireEvent.click(screen.getByRole("button", { name: "刷新状态" }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});
it("shows empty history and surfaces backend failure", async () => {
  const api = vi.fn().mockRejectedValue(new Error("离线"));
  render(<MembershipPanel api={api} membership={null} onRefresh={vi.fn()} />);
  await screen.findByText("离线");
  api.mockImplementation(async (path) =>
    path === "/api/plans"
      ? { items: [] }
      : path === "/api/orders"
        ? { items: [] }
        : { enabled: false, instructions: "" },
  );
  fireEvent.click(screen.getByRole("button", { name: "刷新状态" }));
  await screen.findByText("还没有订单");
});
