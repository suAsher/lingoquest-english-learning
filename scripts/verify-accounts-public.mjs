import { chromium, expect } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const BASE = "https://111.230.113.212";
const OUTPUT = "docs/design-audits/2026-11-07-accounts-release/public";
const MANIFEST = "/private/tmp/accounts-public-smoke-users.json";
// Follow-up for CSS-only releases: no registration, credentials, or mutating API calls.
if (process.argv.includes("--anonymous-hover-only")) {
  const started = Date.now();
  mkdirSync(OUTPUT, { recursive: true });
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    let attemptedWrites = 0;
    await context.route("**/api/**", async (route) => {
      if (["GET", "HEAD"].includes(route.request().method()))
        await route.continue();
      else {
        attemptedWrites += 1;
        await route.abort();
      }
    });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    expect(await page.evaluate(() => isSecureContext)).toBe(true);
    await page
      .getByRole("button", { name: "登录 / 注册", exact: true })
      .click();
    await expect(page.getByRole("heading", { name: "欢迎回来" })).toBeVisible();
    const back = page.getByRole("button", { name: "返回学习", exact: true });
    await back.hover();
    await expect(back).toHaveCSS("color", "rgb(255, 255, 255)");
    await expect(back).toHaveCSS("background-color", "rgb(16, 86, 66)");
    const colors = await back.evaluate((button) => ({
      color: getComputedStyle(button).color,
      backgroundColor: getComputedStyle(button).backgroundColor,
    }));
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      )
      .toBeLessThanOrEqual(0);
    await page.screenshot({
      path: join(OUTPUT, "login-hover-fixed-mobile.png"),
      fullPage: true,
      animations: "disabled",
    });
    expect(attemptedWrites).toBe(0);
    const result = {
      status: "passed",
      mode: "anonymous-read-only-hover",
      colors,
      attemptedWrites,
      durationMs: Date.now() - started,
    };
    writeFileSync(
      join(OUTPUT, "hover-result.json"),
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(
      JSON.stringify({
        status: "failed",
        mode: "anonymous-read-only-hover",
        error: error.name,
        message: String(error.message).split("\n").slice(0, 2).join(" "),
      }),
    );
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
  process.exit(process.exitCode ?? 0);
}

const started = Date.now();
const run = `${Date.now()}-${randomBytes(3).toString("hex")}`;
const password = randomBytes(30).toString("base64url");
const users = [];
const checks = [];
let stage = "preflight",
  browser;
if (existsSync(MANIFEST))
  throw new Error(
    "Cleanup manifest already exists; review it before another public run.",
  );
mkdirSync(OUTPUT, { recursive: true });
writeFileSync(MANIFEST, "[]\n", { mode: 0o600, flag: "wx" });

const record = (name) => {
  checks.push(name);
};
async function capture(page, name) {
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: join(OUTPUT, `${name}-mobile.png`),
    fullPage: true,
    animations: "disabled",
  });
}
async function request(page, path, method = "GET", body) {
  return page.evaluate(
    async ({ path, method, body }) => {
      const sessionResponse = await fetch("/api/session", {
        cache: "no-store",
      });
      const sessionEnvelope = await sessionResponse.json();
      if (!sessionResponse.ok)
        return {
          status: sessionResponse.status,
          code: sessionEnvelope.error?.code,
        };
      const session = sessionEnvelope.data;
      const result = await fetch(path, {
        method,
        cache: "no-store",
        headers: {
          "X-LingoQuest-Request": "1",
          ...(session.user ? { "X-Account-Id": session.user.id } : {}),
          ...(session.csrfToken ? { "X-CSRF-Token": session.csrfToken } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return {
        status: result.status,
        cacheControl: result.headers.get("cache-control"),
        ...(await result.json()),
      };
    },
    { path, method, body },
  );
}
async function register(page, label) {
  const email = `v014-smoke-${run}-${label}@accounts.example.test`;
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByRole("button", { name: "注册新账号" }).click();
  await page.getByLabel("邮箱", { exact: true }).fill(email);
  await page
    .getByLabel("称呼", { exact: true })
    .fill(`Release smoke ${label.toUpperCase()}`);
  await page.getByLabel("密码", { exact: true }).fill(password);
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/auth/register") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  const registration = await responsePromise;
  expect(registration.status()).toBe(200);
  const session = await request(page, "/api/session");
  expect(session.data.user.email).toBe(email);
  users.push({ id: session.data.user.id, email });
  writeFileSync(MANIFEST, JSON.stringify(users, null, 2) + "\n", {
    mode: 0o600,
  });
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  return session.data.user.id;
}
async function logout(page) {
  await page.getByRole("button", { name: "账号与会员", exact: true }).click();
  await page.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();
}

try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  // This bounded account smoke does not download the complete offline media library.
  const options = {
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: "block",
  };
  const aContext = await browser.newContext(options),
    bContext = await browser.newContext(options);
  const a = await aContext.newPage(),
    b = await bContext.newPage();
  a.setDefaultTimeout(20000);
  b.setDefaultTimeout(20000);
  stage = "trusted HTTPS and public configuration";
  await a.goto(BASE, { waitUntil: "domcontentloaded" });
  expect(await a.evaluate(() => isSecureContext)).toBe(true);
  const config = await request(a, "/api/config");
  expect(config.status).toBe(200);
  expect(config.cacheControl).toContain("no-store");
  expect(config.data.emailOtpEnabled).toBe(false);
  expect(config.data.manualPaymentsEnabled).toBe(false);
  expect(config.data.smsEnabled).toBe(false);
  record("trusted HTTPS and API no-store; email/SMS/manual payments disabled");

  stage = "register account A";
  const aId = await register(a, "a");
  const aCookie = (await aContext.cookies(BASE)).find(
    (cookie) => cookie.name === "__Host-lingoquest",
  );
  expect(Boolean(aCookie)).toBe(true);
  expect(aCookie.secure && aCookie.httpOnly).toBe(true);
  expect(aCookie.sameSite).toBe("Strict");
  expect(aCookie.path).toBe("/");
  record("UI registration A; Secure/HttpOnly/SameSite=Strict host cookie");
  stage = "A daily selection cloud persistence";
  await a.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await request(a, "/api/me/progress")).data?.progress?.coach?.minutes,
    )
    .toBe(2);
  await a.reload({ waitUntil: "domcontentloaded" });
  await expect(a.getByText("云端已同步", { exact: true })).toBeVisible();
  await expect(
    a.getByRole("button", { name: "2 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await capture(a, "account-a-synced");
  record("A two-minute selection persisted in cloud and after reload");

  stage = "register B and verify isolation";
  const bId = await register(b, "b");
  expect(bId).not.toBe(aId);
  const bCookie = (await bContext.cookies(BASE)).find(
    (cookie) => cookie.name === "__Host-lingoquest",
  );
  expect(bCookie.value === aCookie.value).toBe(false);
  expect(
    (await request(b, "/api/me/progress")).data.progress.coach?.minutes ?? 10,
  ).toBe(10);
  expect(
    (await request(a, "/api/me/progress")).data.progress.coach.minutes,
  ).toBe(2);
  for (const page of [a, b])
    expect((await request(page, "/api/admin/users")).status).toBe(403);
  record(
    "Two independent regular sessions; A/B progress isolation; admin returns 403",
  );

  stage = "disabled OTP and manual payment enforcement";
  expect(
    (
      await request(b, "/api/auth/email/code", "POST", {
        email: users[1].email,
        purpose: "login",
      })
    ).status,
  ).toBe(503);
  expect(
    (
      await request(b, "/api/orders", "POST", {
        planId: "pro",
        term: "month",
        idempotencyKey: randomUUID(),
      })
    ).status,
  ).toBe(503);
  expect((await request(b, "/api/orders")).data.items).toHaveLength(0);
  await b.getByRole("button", { name: "账号与会员", exact: true }).click();
  await b.getByRole("tab", { name: "会员与订单", exact: true }).click();
  await expect(b.getByText("人工收款尚未开放", { exact: true })).toBeVisible();
  const createButtons = b.getByRole("button", {
    name: "创建订单",
    exact: true,
  });
  await expect(createButtons).toHaveCount(2);
  await expect(createButtons.nth(0)).toBeDisabled();
  await expect(createButtons.nth(1)).toBeDisabled();
  await capture(b, "manual-payments-disabled");
  record("OTP 503; order creation 503 with zero orders; disabled payment UI");

  stage = "mounted offline draft and reconnection";
  await a.bringToFront();
  await expect(a.getByText("云端已同步", { exact: true })).toBeVisible();
  await aContext.setOffline(true);
  await a.getByRole("button", { name: "20 分钟", exact: true }).click();
  await expect(a.getByText("本机草稿待同步", { exact: true })).toBeVisible();
  await capture(a, "offline-draft");
  await aContext.setOffline(false);
  await expect(a.getByText("云端已同步", { exact: true })).toBeVisible();
  await expect
    .poll(
      async () =>
        (await request(a, "/api/me/progress")).data?.progress?.coach?.minutes,
    )
    .toBe(20);
  expect(
    (await request(b, "/api/me/progress")).data.progress.coach?.minutes ?? 10,
  ).toBe(10);
  record(
    "Mounted offline A draft resumes and syncs 20 minutes; B remains separate",
  );

  stage = "UI logout, anonymous privacy, password login";
  await logout(a);
  await a.reload({ waitUntil: "domcontentloaded" });
  await expect(
    a.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();
  await expect(a.getByText("云端已同步", { exact: true })).not.toBeVisible();
  expect((await request(a, "/api/me/progress")).status).toBe(401);
  await expect(
    a.getByRole("button", { name: "10 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await a.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await expect(
    a.getByRole("button", { name: "邮箱验证码登录", exact: true }),
  ).toBeDisabled();
  await capture(a, "login-email-unavailable");
  await a.getByLabel("邮箱", { exact: true }).fill(users[0].email);
  await a.getByLabel("密码", { exact: true }).fill(password);
  await a.getByRole("button", { name: "登录", exact: true }).click();
  await expect(a.getByText("云端已同步", { exact: true })).toBeVisible();
  await expect(
    a.getByRole("button", { name: "20 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await capture(a, "account-a-relogin");
  record(
    "Logout anonymous reload hides A; 401 private progress; password login restores A",
  );
  await logout(a);
  await b.getByRole("button", { name: "退出登录", exact: true }).click();
  await expect(
    b.getByRole("button", { name: "登录 / 注册", exact: true }),
  ).toBeVisible();
  record("Both test sessions logged out");
  const result = {
    status: "passed",
    checks,
    accountCount: users.length,
    screenshotCount: 5,
    durationMs: Date.now() - started,
    cleanupManifest: MANIFEST,
  };
  writeFileSync(
    join(OUTPUT, "result.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
} catch (error) {
  // Never persist passwords, cookies, CSRF values, or response bodies in reports.
  const message = String(error.message)
    .replaceAll(password, "[redacted]")
    .split("\n")
    .slice(0, 2)
    .join(" ");
  const result = {
    status: "failed",
    stage,
    error: error.name,
    message,
    completedChecks: checks,
    accountCount: users.length,
    durationMs: Date.now() - started,
    cleanupManifest: MANIFEST,
  };
  writeFileSync(
    join(OUTPUT, "result.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.error(JSON.stringify(result));
  process.exitCode = 1;
} finally {
  await browser?.close();
}
