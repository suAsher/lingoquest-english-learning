import { test, expect, type Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { navigate } from "./helpers/navigation";

const require = createRequire(import.meta.url);
const Database = require("../../server/node_modules/better-sqlite3");
const PASSWORD = "River2026!";
const AUDIT = "docs/design-audits/2026-12-02-account-redesign";

type Session = { user: { id: string } | null; csrfToken: string | null };
const sessions = new WeakMap<Page, Session>();
async function api(page: Page, path: string, method = "GET", body?: unknown) {
  if (!sessions.has(page) && path !== "/api/session") {
    const response = await page.evaluate(async () => {
      const result = await fetch("/api/session");
      return { status: result.status, ...(await result.json()) };
    });
    expect(response.status, "session discovery before API assertion").toBe(200);
    sessions.set(page, response.data);
  }
  return page.evaluate(
    async ({ path, method, body, session }) => {
      const response = await fetch(path, {
        method,
        headers: {
          "X-LingoQuest-Request": "1",
          ...(session?.user ? { "X-Account-Id": session.user.id } : {}),
          ...(session?.csrfToken ? { "X-CSRF-Token": session.csrfToken } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, ...(await response.json()) };
    },
    { path, method, body, session: sessions.get(page) },
  );
}
async function screenshot(page: Page, name: string, mobile = false) {
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 },
  );
  await expect(
    page.getByText("正在读取服务器记录…", { exact: true }),
  ).not.toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `${AUDIT}/${name}-${mobile ? "mobile" : "desktop"}.png`,
    fullPage: true,
    animations: "disabled",
  });
}
/** Test learners sign in with the part of their fixture address before the "@". */
const handle = (identity: string) =>
  identity.startsWith("owner@") ? identity : identity.split("@")[0];
/** Every new sign-up or activation shows the recovery code once and waits for a confirmation. */
async function keepCode(page: Page) {
  await expect(
    page.getByRole("heading", { name: "请保存你的找回码" }),
  ).toBeVisible();
  const code = (await page.locator("code.account-secret").textContent()) ?? "";
  expect(code).toMatch(/^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
  const enter = page.getByRole("button", { name: "进入学习", exact: true });
  await expect(enter).toBeDisabled();
  await page.getByRole("checkbox").check();
  await enter.click();
  return code;
}
async function register(page: Page, identity: string, name: string) {
  sessions.delete(page);
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByRole("tab", { name: "注册", exact: true }).click();
  await page.getByLabel("账号名", { exact: true }).fill(handle(identity));
  await page.getByLabel("昵称（可不填）", { exact: true }).fill(name);
  await page.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: /我已阅读并同意/ }).check();
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  const code = await keepCode(page);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  return code;
}
async function login(page: Page, identity: string, password = PASSWORD) {
  sessions.delete(page);
  await page.goto("/");
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByLabel("账号", { exact: true }).fill(handle(identity));
  await page.getByLabel("密码", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
}
async function changeName(page: Page, name: string) {
  await navigate(page, "我的成长");
  await page.getByLabel("我希望被称呼为").fill(name);
  await page.getByRole("button", { name: "保存称呼", exact: true }).click();
}
async function logout(page: Page) {
  sessions.delete(page);
  await page.getByRole("button", { name: "账号与会员", exact: true }).click();
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();
}
async function confirmation(page: Page, title: string) {
  const dialog = page.getByRole("dialog", { name: title, exact: true });
  await dialog
    .getByLabel("操作原因")
    .fill("Isolated local release acceptance test");
  await dialog
    .getByRole("button", { name: `确认${title}`, exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
}

test("real account isolation, explicit guest import, offline draft, CAS conflict, and cross-tab logout", async ({
  page,
  browser,
  context,
}) => {
  await page.goto("/");
  await changeName(page, "Guest preserved");
  await register(page, "alice@accounts.example.test", "Alice account");
  let cloud = await api(page, "/api/me/progress");
  expect(cloud.data.progress.name).not.toBe("Guest preserved");
  await page.getByRole("button", { name: "云备份与导入", exact: true }).click();
  await page.getByRole("button", { name: "选择本机游客档案导入" }).click();
  await page.getByRole("button", { name: /预览 Guest preserved/ }).click();
  await expect(page.getByText(/导入预览：Guest preserved/)).toBeVisible();
  expect((await api(page, "/api/me/progress")).data.progress.name).not.toBe(
    "Guest preserved",
  );
  await page.getByRole("button", { name: "确认导入所选游客档案" }).click();
  await expect
    .poll(async () => (await api(page, "/api/me/progress")).data.progress.name)
    .toBe("Guest preserved");
  await context.setOffline(true);
  await changeName(page, "Alice offline draft");
  await expect(page.getByText("本机草稿待同步", { exact: true })).toBeVisible();
  await screenshot(page, "offline-draft", true);
  await context.setOffline(false);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  cloud = await api(page, "/api/me/progress");
  expect(cloud.data.progress.name).toBe("Alice offline draft");
  await logout(page);
  await register(page, "bob@accounts.example.test", "Bob account");
  const bob = await api(page, "/api/me/progress");
  expect(bob.data.progress.name).not.toBe("Alice offline draft");
  await changeName(page, "Bob isolated");
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  await logout(page);
  await login(page, "alice@accounts.example.test");
  expect((await api(page, "/api/me/progress")).data.progress.name).toBe(
    "Alice offline draft",
  );

  const secondContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const second = await secondContext.newPage();
  await login(second, "alice@accounts.example.test");
  await context.setOffline(true);
  await changeName(page, "Alice local draft");
  await expect(page.getByText("本机草稿待同步", { exact: true })).toBeVisible();
  await changeName(second, "Alice remote draft");
  await expect
    .poll(
      async () => (await api(second, "/api/me/progress")).data.progress.name,
    )
    .toBe("Alice remote draft");
  await context.setOffline(false);
  await expect(page.getByText("云端版本冲突", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "使用云端版本" }),
  ).toBeDisabled();
  await screenshot(page, "sync-conflict", true);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出本机账号进度" }).click();
  await download;
  await page.getByRole("button", { name: "使用云端版本" }).click();
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  expect((await api(page, "/api/me/progress")).data.progress.name).toBe(
    "Alice remote draft",
  );
  expect((await api(page, "/api/me/report")).status).toBe(403);
  await api(page, "/api/me/snapshots", "POST");
  await api(page, "/api/me/snapshots", "POST");
  const snapshots = (await api(page, "/api/me/snapshots")).data.items;
  expect(snapshots).toHaveLength(1);
  expect(
    (
      await api(page, `/api/me/snapshots/${snapshots[0].id}/restore`, "POST", {
        expectedRevision: (await api(page, "/api/me/progress")).data.revision,
      })
    ).status,
  ).toBe(403);
  expect((await api(page, "/api/admin/users")).status).toBe(403);
  await secondContext.close();
  const sibling = await context.newPage();
  await sibling.goto("/");
  await expect(sibling.getByText("云端已同步", { exact: true })).toBeVisible();
  await logout(page);
  await expect(
    sibling.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();
  await expect(
    sibling.getByText("云端已同步", { exact: true }),
  ).not.toBeVisible();
  await navigate(page, "我的成长");
  await expect(page.getByLabel("我希望被称呼为")).toHaveValue(
    "Guest preserved",
  );
});

test("password-only owner activation and reauthentication, admin protections, manual payment and server entitlements", async ({
  page,
  browser,
}) => {
  const activation = readFileSync(
    join(process.env.LINGOQUEST_E2E_DIR!, "owner-activation.txt"),
    "utf8",
  ).split("\n")[1];
  await page.goto(activation);
  await page.getByRole("button", { name: "验证激活邀请" }).click();
  await expect(page.locator(".account-secret code")).toHaveCount(0);
  await expect(page.getByLabel("动态验证码")).toHaveCount(0);
  await page.getByLabel("昵称", { exact: true }).fill("Release owner");
  await page.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "激活账号", exact: true }).click();
  await keepCode(page);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "请保存恢复码" })).toHaveCount(
    0,
  );
  expect((await api(page, "/api/session")).data.user.mfaEnabled).toBe(false);
  await logout(page);
  await login(page, "owner@accounts.example.test");
  const ownerSession = (await api(page, "/api/session")).data;
  expect(ownerSession.user.role).toBe("superadmin");
  expect(ownerSession.user.mfaEnabled).toBe(false);
  await page.getByRole("button", { name: "账号与会员", exact: true }).click();
  await page.getByRole("button", { name: "管理后台", exact: true }).click();
  await expect(page.getByRole("heading", { name: "全局管理" })).toBeVisible();
  await screenshot(page, "admin-overview");
  await page.getByRole("tab", { name: "反馈", exact: true }).click();
  await expect(page.getByText("没有这类反馈。")).toBeVisible();
  const owner = (await api(page, "/api/session")).data.user;
  for (const body of [{ status: "disabled" }, { role: "user" }])
    expect(
      (
        await api(page, `/api/admin/users/${owner.id}`, "PATCH", {
          ...body,
          reason: "Verify last owner remains protected",
        })
      ).status,
    ).toBe(409);
  expect(
    (
      await api(page, `/api/admin/users/${owner.id}`, "DELETE", {
        reason: "Verify owner deletion protected",
      })
    ).status,
  ).toBe(409);
  await page.getByRole("tab", { name: "用户", exact: true }).click();
  await page.getByRole("button", { name: "创建邀请", exact: true }).click();
  const invite = page.getByRole("dialog", { name: "创建邀请" });
  await invite.getByLabel("账号名", { exact: true }).fill("invited");
  await invite.getByLabel("昵称", { exact: true }).fill("Invited learner");
  await screenshot(page, "admin-invitation", true);
  // Expire only this isolated fixture's recent-password proof, not the login session.
  const directory = process.env.LINGOQUEST_E2E_DIR!;
  expect(directory).toContain("lingoquest-accounts-e2e-");
  const db = new Database(join(directory, "accounts.sqlite"));
  try {
    expect(
      db
        .prepare("UPDATE sessions SET reauth_until=NULL WHERE user_id=?")
        .run(owner.id).changes,
    ).toBeGreaterThan(0);
  } finally {
    db.close();
  }
  await invite.getByRole("button", { name: "确认创建邀请" }).click();
  await invite.getByRole("button", { name: "重新验证身份" }).click();
  const reauth = page.getByRole("dialog", {
    name: "管理员重新验证",
    exact: true,
  });
  await expect(reauth).toBeVisible();
  await expect(reauth.getByLabel("动态验证码")).toHaveCount(0);
  await expect(reauth.getByLabel("恢复码", { exact: true })).toHaveCount(0);
  await reauth.getByLabel("账号密码").fill("Wrong2026!");
  await reauth.getByRole("button", { name: "验证身份", exact: true }).click();
  await expect(reauth.getByRole("alert")).toBeVisible();
  await reauth.getByLabel("账号密码").fill(PASSWORD);
  await reauth.getByRole("button", { name: "验证身份", exact: true }).click();
  await expect(reauth).not.toBeVisible();
  await expect(invite.getByText("身份已验证，请再次确认操作。")).toBeVisible();
  await invite.getByRole("button", { name: "确认创建邀请" }).click();
  const invitedToken = await invite.getByLabel("一次性激活令牌").inputValue();
  expect(invitedToken.length).toBeGreaterThan(20);
  await invite.getByRole("button", { name: "关闭", exact: true }).click();
  await screenshot(page, "admin-users", true);
  const invitedContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const invited = await invitedContext.newPage();
  await invited.goto(`/#/activate?token=${encodeURIComponent(invitedToken)}`);
  await invited.getByRole("button", { name: "验证激活邀请" }).click();
  await invited.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await invited.getByRole("button", { name: "激活账号", exact: true }).click();
  await keepCode(invited);
  await expect(invited.getByText("云端已同步", { exact: true })).toBeVisible();
  const invitedUser = (await api(invited, "/api/session")).data.user;
  const manage = async (action: string) => {
    await page
      .locator(".admin-user")
      .filter({ hasText: "Invited learner" })
      .click();
    await page
      .getByRole("dialog", { name: "用户详情" })
      .getByRole("button", { name: action, exact: true })
      .click();
    await confirmation(page, action);
  };
  await page.getByRole("tab", { name: "用户", exact: true }).click();
  await page
    .locator(".admin-user")
    .filter({ hasText: "Invited learner" })
    .click();
  await screenshot(page, "admin-user-details", true);
  await page
    .getByRole("dialog", { name: "用户详情" })
    .getByRole("button", { name: "关闭", exact: true })
    .click();
  await manage("退出所有设备");
  expect((await api(invited, "/api/me/progress")).status).toBe(401);
  await manage("禁用账号");
  await manage("恢复账号");
  await invitedContext.close();

  await page.getByRole("tab", { name: "会员与收款", exact: true }).click();
  await page.getByRole("button", { name: "收款设置", exact: true }).click();
  await page
    .getByLabel("实际收款说明")
    .fill(
      "LOCAL TEST ONLY: verify test receipt against isolated acceptance ledger. No real transfers.",
    );
  await page
    .getByLabel("联系渠道")
    .fill("release-support@accounts.example.test");
  await page.getByLabel("启用人工收款").check();
  await page.getByRole("button", { name: "保存收款设置", exact: true }).click();
  await confirmation(page, "保存收款设置");
  await screenshot(page, "admin-payment-settings", true);
  const learnerContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const learner = await learnerContext.newPage();
  await learner.goto("/");
  await register(learner, "paid@accounts.example.test", "Paid test learner");
  await changeName(learner, "Report source record");
  await expect(learner.getByText("云端已同步", { exact: true })).toBeVisible();
  await learner
    .getByRole("button", { name: "账号与会员", exact: true })
    .click();
  await learner.getByRole("tab", { name: "会员与订单", exact: true }).click();
  await learner
    .locator("article")
    .filter({ has: learner.getByRole("heading", { name: /Pro/ }) })
    .getByRole("button", { name: "创建订单" })
    .click();
  await learner.getByLabel("付款人姓名").fill("Isolated test payer");
  await learner
    .getByLabel("转账备注 / 凭证编号")
    .fill("TEST-LEDGER-20261107-001");
  await learner.getByRole("button", { name: "提交核款申请" }).click();
  await expect(
    learner.getByText("等待人工核款", { exact: true }),
  ).toBeVisible();
  const order = (await api(learner, "/api/orders")).data.items[0];
  expect((await api(learner, "/api/me/membership")).data.planId).toBe("free");
  expect((await api(learner, "/api/me/report")).status).toBe(403);
  expect(
    (
      await api(learner, `/api/admin/orders/${order.id}/approve`, "POST", {
        amountCents: 1990,
        receiptReference: "TEST-LEDGER-20261107-001",
        reason: "Should be forbidden",
      })
    ).status,
  ).toBe(403);
  await screenshot(learner, "membership-pending", true);
  await page.getByRole("button", { name: "订单", exact: true }).click();
  await page.getByRole("button", { name: "核对到账", exact: true }).click();
  const approve = page.getByRole("dialog", { name: "核对到账" });
  await approve
    .getByLabel("实际到账金额（元）")
    .fill((order.amountCents / 100).toFixed(2));
  await approve.getByLabel("收款流水号").fill("TEST-LEDGER-20261107-001");
  await screenshot(page, "admin-approval", true);
  await confirmation(page, "核对到账");
  const membership = (await api(learner, "/api/me/membership")).data;
  expect(membership.planId).toBe("pro");
  expect(membership.snapshotLimit).toBe(90);
  expect(membership.reportExport).toBe(true);
  const replay = await api(
    page,
    `/api/admin/orders/${order.id}/approve`,
    "POST",
    {
      amountCents: order.amountCents,
      receiptReference: "TEST-LEDGER-20261107-001",
      reason: "Idempotent replay against test ledger",
    },
  );
  expect(replay.status).toBe(200);
  expect((await api(learner, "/api/me/membership")).data.expiresAt).toBe(
    membership.expiresAt,
  );
  expect((await api(learner, "/api/me/report")).data.name).toBe(
    "Report source record",
  );
  const snapshot = (await api(learner, "/api/me/snapshots", "POST")).data;
  const before = (await api(learner, "/api/me/progress")).data;
  expect(
    (
      await api(learner, `/api/me/snapshots/${snapshot.id}/restore`, "POST", {
        expectedRevision: before.revision,
      })
    ).status,
  ).toBe(200);
  await learner.getByRole("button", { name: "刷新状态" }).click();
  await expect(learner.getByText("已核款开通", { exact: true })).toBeVisible();
  await screenshot(learner, "membership-active");
  for (const tab of [
    "概览",
    "数据大盘",
    "用户",
    "反馈",
    "会员与收款",
    "操作记录",
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await screenshot(page, `admin-tab-${tab}`, true);
  }
  // Exercise a second privileged identity through the same public activation UI.
  const adminInvitation = await api(page, "/api/admin/users", "POST", {
    email: "admin@accounts.example.test",
    name: "Ordinary admin",
    role: "admin",
  });
  expect(adminInvitation.status).toBe(200);
  const adminContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const admin = await adminContext.newPage();
  await admin.goto(
    `/#/activate?token=${encodeURIComponent(adminInvitation.data.activationToken)}`,
  );
  await admin.getByRole("button", { name: "验证激活邀请" }).click();
  await expect(admin.locator(".account-secret code")).toHaveCount(0);
  await expect(admin.getByLabel("动态验证码")).toHaveCount(0);
  await admin.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await admin.getByRole("button", { name: "激活账号", exact: true }).click();
  await keepCode(admin);
  await expect(admin.getByText("云端已同步", { exact: true })).toBeVisible();
  await expect(
    admin.getByRole("heading", { name: "请保存恢复码" }),
  ).toHaveCount(0);
  expect((await api(admin, "/api/session")).data.user.mfaEnabled).toBe(false);
  expect((await api(admin, "/api/admin/users")).status).toBe(200);
  expect(
    (
      await api(admin, "/api/admin/users", "POST", {
        email: "forbidden-admin@accounts.example.test",
        name: "Not created",
        role: "admin",
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await api(admin, `/api/admin/users/${owner.id}`, "PATCH", {
        status: "disabled",
        reason: "Verify superadmin target authorization",
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await api(admin, `/api/admin/users/${invitedUser.id}`, "PATCH", {
        role: "admin",
        reason: "Verify ordinary admin cannot elevate users",
      })
    ).status,
  ).toBe(403);
  expect(
    (
      await api(
        admin,
        `/api/admin/users/${invitedUser.id}/membership`,
        "POST",
        {
          planId: "plus",
          days: 30,
          reason: "Plus acceptance entitlement",
        },
      )
    ).status,
  ).toBe(200);
  await adminContext.close();
  const plusContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const plus = await plusContext.newPage();
  await login(plus, "invited@accounts.example.test");
  expect((await api(plus, "/api/me/membership")).data.snapshotLimit).toBe(30);
  expect((await api(plus, "/api/me/report")).status).toBe(403);
  const plusSnapshot = await api(plus, "/api/me/snapshots", "POST");
  expect(
    (
      await api(
        plus,
        `/api/me/snapshots/${plusSnapshot.data.id}/restore`,
        "POST",
        {
          expectedRevision: (await api(plus, "/api/me/progress")).data.revision,
        },
      )
    ).status,
  ).toBe(200);
  await plusContext.close();
  const audit = (await api(page, "/api/admin/audit")).data.items;
  expect(
    audit.some((item: { action: string }) => item.action === "order.approve"),
  ).toBe(true);
  expect(JSON.stringify(audit)).not.toContain(invitedToken);
  expect(invitedUser.role).toBe("user");
  await learnerContext.close();
});

test("mobile sign-in needs no e-mail or phone; recovery code, login name change and device list work end to end", async ({
  page,
  browser,
}) => {
  // The earlier tests share this address; start with fresh rate-limit budgets in the isolated database.
  const directory = process.env.LINGOQUEST_E2E_DIR!;
  expect(directory).toContain("lingoquest-accounts-e2e-");
  const limits = new Database(join(directory, "accounts.sqlite"));
  try {
    limits.prepare("DELETE FROM rate_limits").run();
  } finally {
    limits.close();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await screenshot(page, "guest-entry", true);
  await expect(
    page.getByRole("button", { name: "登录或注册", exact: true }),
  ).toBeVisible();
  await navigate(page, "我的成长");
  await page.getByRole("button", { name: "切换学习档案" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "关闭档案管理" }).click();
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await navigate(page, "今天");
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await expect(page.getByLabel("邮箱")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "邮箱验证码登录" }),
  ).toHaveCount(0);
  await expect(page.getByText(/手机验证码/)).toHaveCount(0);
  await screenshot(page, "login", true);
  // No mail service is configured, so the e-mail routes stay closed.
  expect(
    (
      await api(page, "/api/auth/email/code", "POST", {
        email: "nobody@accounts.example.test",
        purpose: "login",
      })
    ).status,
  ).toBe(503);

  // Registration refuses weak choices in the browser's own words, then shows the code once.
  await page.getByRole("tab", { name: "注册", exact: true }).click();
  await screenshot(page, "register", true);
  await page.getByLabel("账号名", { exact: true }).fill("carol_01");
  await page.getByLabel("设置密码", { exact: true }).fill("12345678");
  await expect(
    page.getByRole("button", { name: "创建账号", exact: true }),
  ).toBeDisabled();
  await page.getByRole("checkbox", { name: /我已阅读并同意/ }).check();
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "请保存你的找回码" }),
  ).toBeVisible();
  await screenshot(page, "recovery-code", true);
  const code = await keepCode(page);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  sessions.delete(page);
  const me = (await api(page, "/api/session")).data;
  expect(me.user.username).toBe("carol_01");
  expect(me.user.email).toBeNull();
  expect(me.permissions).toEqual([]);
  expect((await api(page, "/api/admin/users")).status).toBe(403);

  // A second device signs in; the first sees it and signs it out.
  const otherContext = await browser.newContext({
    baseURL: "http://localhost:4175",
  });
  const other = await otherContext.newPage();
  await login(other, "carol_01");
  await page.getByRole("button", { name: "账号与会员", exact: true }).click();
  const devices = page.locator(".account-devices li");
  await expect(devices).toHaveCount(2);
  await expect(devices.filter({ hasText: "当前设备" })).toHaveCount(1);
  await screenshot(page, "account-security", true);
  await devices.filter({ hasNotText: "当前设备" }).getByRole("button").click();
  await expect(devices).toHaveCount(1);
  await other.reload();
  await expect(
    other.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();

  // Forgotten password: account name + recovery code, no administrator involved.
  sessions.delete(page);
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByRole("button", { name: "忘记密码", exact: true }).click();
  await page.getByLabel("账号", { exact: true }).fill("Carol_01");
  await page
    .getByLabel("找回码", { exact: true })
    .fill("AAAAA-AAAAA-AAAAA-AAAAA");
  await page.getByLabel("新密码", { exact: true }).fill("Harbor2027?");
  await page
    .getByRole("button", { name: "重设密码并登录", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  await screenshot(page, "recover", true);
  await page.getByLabel("找回码", { exact: true }).fill(code.toLowerCase());
  await page
    .getByRole("button", { name: "重设密码并登录", exact: true })
    .click();
  const replacement = await keepCode(page);
  expect(replacement).not.toBe(code);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  sessions.delete(page);
  await logout(page);
  // The old password and the spent code are both dead.
  expect(
    (
      await api(page, "/api/auth/login", "POST", {
        account: "carol_01",
        password: PASSWORD,
      })
    ).status,
  ).toBe(401);
  expect(
    (
      await api(page, "/api/auth/recover", "POST", {
        account: "carol_01",
        resetCode: code,
        password: PASSWORD,
      })
    ).status,
  ).toBe(401);
  await login(other, "carol_01", "Harbor2027?");
  await otherContext.close();
});

test("guest progress and a private script require separate choices", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: /先试一句/ }).click();
  // The sentence is heard or read before the question can be answered.
  await page.getByRole("button", { name: /看原句/ }).click();
  await page.getByRole("button", { name: "有点紧张" }).click();
  await page.getByRole("button", { name: "看看一种说法" }).click();
  await page.getByRole("button", { name: "我已练过，查看小结" }).click();
  await page.getByRole("button", { name: "改成我的讲稿" }).click();
  await page.getByLabel("讲稿标题").fill("A private draft");
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A private draft" }),
  ).toBeVisible();
  await navigate(page, "今天");
  await register(page, "scene_guest", "Starter");
  await expect(page.getByLabel("导入游客记录")).toContainText("游客讲稿");
  await page.getByRole("button", { name: "导入到账号", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await api(page, "/api/me/progress")).data.progress.starter?.entries
          .work.choice,
    )
    .toBe(0);
  await navigate(page, "我的");
  await page.getByRole("button", { name: "我的讲稿", exact: true }).click();
  await page.getByText("从本机游客档案复制讲稿").click();
  await page.getByRole("button", { name: "查看本机游客讲稿" }).click();
  await page.getByRole("button", { name: /预览副本.*A private draft/ }).click();
  await expect(page.getByLabel("英文原稿")).toHaveValue(/showing me around/);
  expect((await api(page, "/api/me/scripts")).data.items).toHaveLength(0);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect
    .poll(async () => (await api(page, "/api/me/scripts")).data.items[0]?.title)
    .toBe("A private draft");
});

test("feedback: a learner reports from a question and the form, and sees the answer on the next visit", async ({
  page,
}, info) => {
  await page.goto("/");
  await register(page, "feedback_user@accounts.example.test", "Feedback");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("lingoquest:report", { detail: "词汇 · deadline" }),
    ),
  );
  const dialog = page.getByRole("dialog", { name: "这题有问题" });
  await dialog.getByLabel("哪里不对（可不填）").fill("例句和意思对不上");
  await page.screenshot({ path: info.outputPath("report.png") });
  await dialog.getByRole("button", { name: "提交", exact: true }).click();
  await dialog.getByRole("button", { name: "继续练习" }).click();

  await page.getByRole("button", { name: "问题和建议", exact: true }).click();
  await expect(page.getByText("例句和意思对不上")).toBeVisible();
  await page.getByRole("button", { name: "想要新功能" }).click();
  await page.getByLabel("说说情况").fill("想要夜间模式");
  await page.getByRole("button", { name: "提交", exact: true }).click();
  await expect(page.getByText(/^已提交/)).toBeVisible();

  const db = new Database(
    join(process.env.LINGOQUEST_E2E_DIR!, "accounts.sqlite"),
  );
  try {
    expect(
      db
        .prepare(
          "UPDATE feedback SET status='done',reply='已修正例句',unread=1 WHERE kind='content'",
        )
        .run().changes,
    ).toBe(1);
  } finally {
    db.close();
  }
  await page.goto("/");
  await page.getByRole("button", { name: "问题和建议（有新回复）" }).click();
  await expect(page.getByText("回复：已修正例句")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({
    path: info.outputPath("feedback.png"),
    fullPage: true,
  });
});
