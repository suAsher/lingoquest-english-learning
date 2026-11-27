import { chromium, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-personal-scripts/public";
const title = "Public verification · local draft";
const text = "Hello everyone. I enjoy learning English. Thank you for listening.";
mkdirSync(output, { recursive: true });
const started = Date.now();
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  let attemptedWrites = 0;
  await context.route("**/api/**", async route => {
    if (["GET", "HEAD"].includes(route.request().method())) await route.continue();
    else { attemptedWrites += 1; await route.abort(); }
  });
  const page = await context.newPage();
  await page.goto(`${base}/#/scripts`, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await expect(page.getByRole("heading", { name: "我的讲稿", exact: true })).toBeVisible();
  const health = await context.request.get(`${base}/api/health`);
  expect(health.status()).toBe(200);
  expect((await health.json()).data.version).toBe("0.15.0");
  const privateRead = await context.request.get(`${base}/api/me/scripts`);
  expect(privateRead.status()).toBe(401);
  expect(privateRead.headers()["cache-control"]).toContain("no-store");

  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page.getByLabel("讲稿标题", { exact: true }).fill(title);
  await page.getByLabel("英文原稿", { exact: true }).fill(text);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "自查：这一句读完了", exact: true }).click();
  await expect(page.getByRole("button", { name: "已自查读完这一句", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "转写与文字核对", exact: true }).click();
  await page.getByRole("textbox", { name: "核对文字", exact: true }).fill("Hello somebody");
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(page.getByRole("region", { name: "文字核对结果" })).toBeVisible();
  await expect(page.getByText("手动文字核对", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("讲稿已保存", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: join(output, "mobile-text-check.png"), fullPage: true, animations: "disabled" });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出讲稿", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  await page.reload();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByRole("button", { name: "已自查读完这一句", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "整篇演练", exact: true }).click();
  await expect(page.getByText(/单次最多 600 秒/)).toBeVisible();
  await page.screenshot({ path: join(output, "mobile-full-rehearsal.png"), fullPage: true, animations: "disabled" });
  await page.getByRole("button", { name: "删除讲稿", exact: true }).click();
  await page.getByRole("button", { name: "确认删除讲稿", exact: true }).click();
  await expect(page.getByRole("heading", { name: title, exact: true })).toHaveCount(0);
  expect(attemptedWrites).toBe(0);
  const result = { status: "passed", version: "0.15.0", trustedTls: true, privateAnonymousStatus: 401, attemptedApiWrites: attemptedWrites, scope: "isolated guest CRUD, self-check, text comparison, export, reload, full rehearsal UI; no production accounts created", audioBoundary: "No claim of real-device TTS, speech recognition or microphone assessment", serviceWorkers: "blocked for bounded feature smoke; offline cache verified separately", durationMs: Date.now() - started };
  writeFileSync(join(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
} finally { await browser.close(); }
