import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminConsole from "./AdminConsole";

afterEach(cleanup);
const user = {
  id: "admin",
  email: "owner@example.com",
  username: null,
  resetCodeSet: false,
  name: "站点管理员",
  role: "superadmin" as const,
  status: "active" as const,
  emailVerified: true,
  mfaEnabled: true,
  createdAt: "2026-11-06T00:00:00Z",
};
const learner = {
  ...user,
  id: "learner",
  email: "learner@example.com",
  name: "小林",
  role: "user",
  membership: { planName: "免费" },
};
const plans = [
  {
    id: "plus",
    name: "进阶",
    monthlyPriceCents: 990,
    yearlyPriceCents: 9900,
    active: true,
    snapshotLimit: 30,
    reportExport: false,
  },
];
function setup(
  override?: (
    path: string,
    options?: { method?: string; body?: unknown },
  ) => unknown,
  role = user.role as string,
) {
  const api = vi.fn(
    async (path: string, options?: { method?: string; body?: unknown }) => {
      const result = override?.(path, options);
      if (result !== undefined) return await result;
      if (options?.method && options.method !== "GET")
        return {
          user: learner,
          activationToken: "once-only-token",
          expiresAt: "2026-11-07T00:00:00Z",
        };
      if (path.includes("/overview"))
        return {
          users: { total: 2, active: 2 },
          orders: { submitted: 1 },
          revenueCents: 990,
          activeMemberships: 1,
        };
      if (path.includes("/plans")) return { items: plans };
      if (path.includes("/settings/payments"))
        return { enabled: false, instructions: "", supportText: "" };
      if (path.includes("/audit"))
        return {
          items: [
            {
              id: "a",
              action: "user.update",
              targetId: "learner",
              actorId: "admin",
              details: { reason: "身份核验", password: "hidden-secret" },
              createdAt: user.createdAt,
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        };
      if (path.includes("/orders"))
        return {
          items: [
            {
              id: "order1",
              userEmail: learner.email,
              planName: "进阶",
              amountCents: 990,
              status: "submitted",
              createdAt: user.createdAt,
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        };
      if (path.includes("/progress"))
        return { revision: 2, progress: { xp: 10 }, updatedAt: user.createdAt };
      return { items: [learner], total: 25, page: 1, limit: 20 };
    },
  );
  const onReauthenticate = vi.fn(async () => true);
  const onBack = vi.fn();
  render(
    <AdminConsole
      api={api}
      user={{ ...user, role: role as typeof user.role }}
      permissions={PERMISSIONS[role] ?? []}
      onReauthenticate={onReauthenticate}
      onBack={onBack}
    />,
  );
  return { api, onReauthenticate, onBack };
}
async function tab(name: string) {
  fireEvent.click(screen.getByRole("tab", { name }));
}
function field(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}

const SUPPORT = [
  "admin.access",
  "feedback.manage",
  "users.read",
  "users.progress",
  "users.reset",
  "orders.read",
  "plans.read",
];
const ADMIN = [
  ...SUPPORT,
  "overview.read",
  "users.manage",
  "orders.manage",
  "audit.read",
  "settings.read",
];
// Mirrors server/permissions.mjs, which is the source of truth.
const PERMISSIONS: Record<string, string[]> = {
  support: SUPPORT,
  admin: ADMIN,
  superadmin: [
    ...ADMIN,
    "users.delete",
    "roles.assign",
    "plans.manage",
    "settings.manage",
  ],
};

describe("global administration", () => {
  it("support staff see users and orders read-only, plus the reset they are allowed", async () => {
    setup(undefined, "support");
    expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual([
      "用户",
      "反馈",
      "订单",
    ]);
    expect(screen.getByText(/· 客服$/)).toBeTruthy();
    await screen.findByText("learner@example.com");
    for (const name of ["学习记录", "撤销登录会话", "重置登录邀请"])
      expect(screen.getByRole("button", { name })).toBeTruthy();
    for (const name of [
      "创建邀请",
      "管理会员",
      "修改姓名",
      "禁用账号",
      "更改角色",
      "删除账号",
    ])
      expect(screen.queryByRole("button", { name })).toBeNull();
    await tab("订单");
    await screen.findByText("¥9.90");
    expect(screen.queryByRole("button", { name: "核对到账" })).toBeNull();
  });
  it("admins manage users and orders but leave roles, deletion, plans and settings to the owner", async () => {
    setup(undefined, "admin");
    expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual([
      "概览",
      "用户",
      "反馈",
      "订单",
      "收款设置",
      "审计",
    ]);
    await tab("用户");
    await screen.findByText("learner@example.com");
    for (const name of ["创建邀请", "管理会员", "禁用账号"])
      expect(screen.getByRole("button", { name })).toBeTruthy();
    for (const name of ["更改角色", "删除账号"])
      expect(screen.queryByRole("button", { name })).toBeNull();
    await tab("收款设置");
    await screen.findByText("只有所有者可以修改收款设置。");
    expect(screen.queryByRole("button", { name: "保存收款设置" })).toBeNull();
  });
  it("shows real overview and lets the administrator return", async () => {
    const { onBack } = setup();
    expect(await screen.findByText("¥9.90")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "返回学习" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
  it("searches and paginates server users, creates a one-time invitation", async () => {
    const { api } = setup();
    await tab("用户");
    await screen.findByText("learner@example.com");
    field("搜索账号名、昵称或邮箱", "小林");
    fireEvent.click(screen.getByRole("button", { name: "搜索" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/api/admin/users?q=%E5%B0%8F%E6%9E%97&page=1&limit=20",
        expect.anything(),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "下一页" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        expect.stringContaining("page=2"),
        expect.anything(),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "创建邀请" }));
    field("账号名", "New_User");
    field("昵称", "新用户");
    fireEvent.click(screen.getByRole("button", { name: "确认创建邀请" }));
    expect(await screen.findByDisplayValue("once-only-token")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "关闭" }));
    expect(screen.queryByDisplayValue("once-only-token")).toBeNull();
  });
  it("requires explicit reauthentication and resubmission for sensitive operations", async () => {
    let attempt = 0;
    const { api, onReauthenticate } = setup((path, options) => {
      if (
        path.endsWith("/learner") &&
        options?.method === "PATCH" &&
        attempt++ === 0
      )
        throw Object.assign(new Error("请重新验证"), {
          code: "REAUTH_REQUIRED",
        });
    });
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "禁用账号" }));
    field("操作原因", "确认滥用");
    fireEvent.click(screen.getByRole("button", { name: "确认禁用账号" }));
    await screen.findByRole("button", { name: "重新验证身份" });
    expect(onReauthenticate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "重新验证身份" }));
    await screen.findByText("身份已验证，请再次确认操作。");
    expect(
      api.mock.calls.filter(([, o]) => o?.method === "PATCH"),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "确认禁用账号" }));
    await screen.findByText("操作已完成");
  });
  it("approves exact actual amount with an external receipt reference", async () => {
    const { api } = setup();
    await tab("订单");
    fireEvent.click(await screen.findByRole("button", { name: "核对到账" }));
    field("实际到账金额（元）", "9.90");
    field("收款流水号", "bank-123");
    field("操作原因", "银行核对完成");
    fireEvent.click(screen.getByRole("button", { name: "确认核对到账" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/orders/order1/approve", {
        method: "POST",
        body: {
          amountCents: 990,
          receiptReference: "bank-123",
          reason: "银行核对完成",
        },
      }),
    );
  });
  it("edits plan prices and requires real payment instructions before enabling", async () => {
    const { api } = setup();
    await tab("套餐");
    fireEvent.click(await screen.findByRole("button", { name: "编辑套餐" }));
    field("月费（元）", "0.29");
    field("操作原因", "价格调整");
    fireEvent.click(screen.getByRole("button", { name: "确认编辑套餐" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/plans/plus", {
        method: "PATCH",
        body: {
          name: "进阶",
          monthlyPriceCents: 29,
          yearlyPriceCents: 9900,
          active: true,
          reason: "价格调整",
        },
      }),
    );
    await tab("收款设置");
    await screen.findByLabelText("启用人工收款");
    fireEvent.click(screen.getByLabelText("启用人工收款"));
    fireEvent.click(screen.getByRole("button", { name: "保存收款设置" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    field("实际收款说明", "请联系确认收款账户后转账");
    field("联系渠道", "support@example.com");
    fireEvent.click(screen.getByRole("button", { name: "保存收款设置" }));
    field("操作原因", "已配置真实渠道");
    fireEvent.click(screen.getByRole("button", { name: "确认保存收款设置" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/settings/payments", {
        method: "PUT",
        body: {
          enabled: true,
          instructions: "请联系确认收款账户后转账",
          supportText: "support@example.com",
          reason: "已配置真实渠道",
        },
      }),
    );
  });
  it("shows readable audit records without secret fields", async () => {
    setup();
    await tab("审计");
    expect(await screen.findByText("身份核验")).toBeTruthy();
    expect(screen.queryByText("hidden-secret")).toBeNull();
  });
  it("restricts role editing to super administrators and shows uploaded progress", async () => {
    setup(undefined, "admin");
    await tab("用户");
    await screen.findByText("learner@example.com");
    expect(screen.queryByRole("button", { name: "更改角色" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "学习记录" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("云端版本：2")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
  });
  it("keeps keyboard focus inside the uploaded-record dialog and closes on Escape", async () => {
    setup();
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "学习记录" }));
    const dialog = await screen.findByRole("dialog");
    const download = await within(dialog).findByRole("button", {
      name: "下载学习记录 JSON",
    });
    const close = within(dialog).getByRole("button", { name: "关闭" });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab" });
    expect(document.activeElement).toBe(download);
    fireEvent.keyDown(download, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("shows how much feedback waits, and answers it", async () => {
    const { api } = setup((path, options) =>
      path.startsWith("/api/admin/feedback") && !options?.method
        ? {
            items: [
              {
                id: "f1",
                kind: "content",
                text: "这句翻译不通",
                where: "阅读 · 第 1 题",
                status: "new",
                reply: "",
                version: "0.38.0",
                client: "微信小程序 · iOS 27.0",
                createdAt: "2026-12-27T00:00:00Z",
                user: { id: "learner", name: "小林", account: null },
              },
            ],
            total: 1,
            waiting: 1,
            page: 1,
            limit: 20,
          }
        : undefined,
    );
    fireEvent.click(
      await screen.findByRole("tab", { name: "反馈 · 1 条待处理" }),
    );
    expect(await screen.findByText("这句翻译不通")).toBeTruthy();
    expect(screen.getByText("微信小程序 · iOS 27.0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "处理和回复" }));
    field("状态", "done");
    fireEvent.click(screen.getByRole("button", { name: "确认处理反馈" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/feedback/f1", {
        method: "PATCH",
        body: { status: "done", reply: "" },
      }),
    );
  });

  it("grants a membership, edits a role and revokes sessions using separate confirmations", async () => {
    const { api } = setup();
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "管理会员" }));
    field("会员方案", "plus");
    field("赠送天数", "90");
    field("操作原因", "课程活动赠送");
    fireEvent.click(screen.getByRole("button", { name: "确认管理会员" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/users/learner/membership", {
        method: "POST",
        body: { planId: "plus", days: 90, reason: "课程活动赠送" },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "更改角色" }));
    field("角色", "admin");
    field("操作原因", "授予管理职责");
    fireEvent.click(screen.getByRole("button", { name: "确认更改角色" }));
    await screen.findByText("操作已完成");
    fireEvent.click(
      await screen.findByRole("button", { name: "撤销登录会话" }),
    );
    field("操作原因", "设备遗失");
    fireEvent.click(screen.getByRole("button", { name: "确认撤销登录会话" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        "/api/admin/users/learner/revoke-sessions",
        { method: "POST", body: { reason: "设备遗失" } },
      ),
    );
  });
  it("restores disabled accounts and requires explicit deletion confirmation", async () => {
    const { api } = setup((path, options) =>
      path.includes("/users?") && !options?.method
        ? { items: [{ ...learner, status: "disabled" }], total: 1 }
        : undefined,
    );
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "恢复账号" }));
    field("操作原因", "申诉已通过");
    fireEvent.click(screen.getByRole("button", { name: "确认恢复账号" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/users/learner", {
        method: "PATCH",
        body: { status: "active", reason: "申诉已通过" },
      }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "删除账号" }));
    expect(screen.getByText(/服务器学习记录将清除/)).toBeTruthy();
    field("操作原因", "本人要求删除");
    fireEvent.click(screen.getByRole("button", { name: "确认删除账号" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/users/learner", {
        method: "DELETE",
        body: { reason: "本人要求删除" },
      }),
    );
  });
  it("regenerates pending invitations and edits display names", async () => {
    const { api } = setup((path, options) =>
      path.includes("/users?") && !options?.method
        ? { items: [{ ...learner, status: "pending" }], total: 1 }
        : undefined,
    );
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "修改姓名" }));
    field("姓名", "新姓名");
    field("操作原因", "更正姓名");
    fireEvent.click(screen.getByRole("button", { name: "确认修改姓名" }));
    await screen.findByText("操作已完成");
    fireEvent.click(
      await screen.findByRole("button", { name: "重新生成邀请" }),
    );
    field("操作原因", "上次邀请过期");
    fireEvent.click(screen.getByRole("button", { name: "确认重新生成邀请" }));
    expect(await screen.findByDisplayValue("once-only-token")).toBeTruthy();
    expect(api).toHaveBeenCalledWith("/api/admin/users/learner/activation", {
      method: "POST",
      body: { reason: "上次邀请过期" },
    });
  });
  it("filters orders, rejects an unconfirmed transfer and records an external refund", async () => {
    const { api } = setup((path, options) =>
      path.startsWith("/api/admin/orders?") && !options?.method
        ? {
            items: [
              {
                id: "o",
                planName: "专业",
                amountCents: 1990,
                status: path.includes("status=paid") ? "paid" : "submitted",
                payerName: "付款人",
                reference: "用户附言",
                reviewNote: "处理中",
                createdAt: user.createdAt,
              },
            ],
            total: 1,
          }
        : undefined,
    );
    await tab("订单");
    fireEvent.click(await screen.findByRole("button", { name: "拒绝核款" }));
    field("操作原因", "未查询到对应到账");
    fireEvent.click(screen.getByRole("button", { name: "确认拒绝核款" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/orders/o/reject", {
        method: "POST",
        body: { reason: "未查询到对应到账" },
      }),
    );
    field("订单状态", "paid");
    fireEvent.click(
      await screen.findByRole("button", { name: "记录线下退款" }),
    );
    expect(screen.getByText(/不会自动转账/)).toBeTruthy();
    field("退款流水号", "refund-1");
    field("操作原因", "已原路退回");
    fireEvent.click(screen.getByRole("button", { name: "确认记录线下退款" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/orders/o/refund", {
        method: "POST",
        body: { refundReference: "refund-1", reason: "已原路退回" },
      }),
    );
  });
  it("recovers loading failure and paginates backward", async () => {
    let attempt = 0;
    const { api } = setup((path) => {
      if (path.includes("/overview") && attempt++ === 0)
        throw new Error("暂时离线");
    });
    await screen.findByText("暂时离线");
    fireEvent.click(screen.getByRole("button", { name: "重试加载" }));
    await screen.findByText("¥9.90");
    await tab("用户");
    fireEvent.click(await screen.findByRole("button", { name: "下一页" }));
    fireEvent.click(await screen.findByRole("button", { name: "上一页" }));
    await waitFor(() =>
      expect(api).toHaveBeenLastCalledWith(
        "/api/admin/users?q=&page=1&limit=20",
        expect.anything(),
      ),
    );
  });
  it("offers no administration controls to ordinary users", async () => {
    const { api } = setup(undefined, "user");
    expect(screen.getByRole("alert").textContent).toContain("没有管理权限");
    expect(api).not.toHaveBeenCalled();
  });
  it("offers an explicit login reset for administrator-assisted account recovery", async () => {
    const { api } = setup();
    await tab("用户");
    fireEvent.click(
      await screen.findByRole("button", { name: "重置登录邀请" }),
    );
    expect(screen.getByText(/原密码、双重验证和登录会话将失效/)).toBeTruthy();
    field("操作原因", "本人身份核实后协助找回");
    fireEvent.click(screen.getByRole("button", { name: "确认重置登录邀请" }));
    await screen.findByDisplayValue("once-only-token");
    expect(api).toHaveBeenCalledWith("/api/admin/users/learner/activation", {
      method: "POST",
      body: { reason: "本人身份核实后协助找回" },
    });
  });
  it("keeps the free plan available and free while allowing its name to change", async () => {
    const { api } = setup((path) =>
      path.includes("/plans")
        ? {
            items: [
              {
                ...plans[0],
                id: "free",
                name: "免费",
                monthlyPriceCents: 0,
                yearlyPriceCents: 0,
              },
            ],
          }
        : undefined,
    );
    await tab("套餐");
    fireEvent.click(await screen.findByRole("button", { name: "编辑套餐" }));
    expect(screen.queryByLabelText("月费（元）")).toBeNull();
    expect(screen.queryByLabelText("上架套餐")).toBeNull();
    field("套餐名称", "基础免费");
    field("操作原因", "名称调整");
    fireEvent.click(screen.getByRole("button", { name: "确认编辑套餐" }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/api/admin/plans/free", {
        method: "PATCH",
        body: { name: "基础免费", reason: "名称调整" },
      }),
    );
  });
  it("shows empty lists and safe human-readable audit details", async () => {
    setup((path) => {
      if (path.includes("/users?") || path.includes("/orders?"))
        return { items: [], total: 0 };
      if (path.includes("/audit"))
        return {
          items: [
            {
              id: "a",
              action: "payments.update",
              actorId: null,
              targetId: null,
              details: { enabled: false, changed: { active: true } },
              createdAt: user.createdAt,
            },
          ],
          total: 1,
        };
    });
    await tab("用户");
    expect(await screen.findByText("没有找到匹配的用户。")).toBeTruthy();
    await tab("订单");
    expect(await screen.findByText("当前没有符合条件的订单。")).toBeTruthy();
    await tab("审计");
    expect(await screen.findByText("修改收款设置")).toBeTruthy();
    expect(screen.getByText("否")).toBeTruthy();
  });
});
