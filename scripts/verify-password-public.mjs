import { chromium, expect } from "@playwright/test";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-password-policy/public";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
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
  for (const [url, file] of [
    ["/", "index.html"],
    ["/sw.js", "sw.js"],
  ]) {
    const response = await context.request.get(`${base}${url}`);
    expect(response.status()).toBe(200);
    expect(sha(await response.body())).toBe(sha(readFileSync(`dist/${file}`)));
  }
  const health = await context.request.get(`${base}/api/health`);
  expect(health.status()).toBe(200);
  expect((await health.json()).data.version).toBe("0.15.1");
  const page = await context.newPage();
  await page.goto(base, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await expect(page.getByLabel("密码", { exact: true })).toHaveAttribute(
    "minlength",
    "1",
  );
  await page.getByRole("button", { name: "注册新账号" }).click();
  const password = page.getByLabel("密码", { exact: true });
  await expect(password).toHaveAttribute("minlength", "10");
  await expect(password).toHaveAttribute("maxlength", "128");
  await expect(page.getByText(/密码至少 10 个字符/)).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `${output}/register-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  expect(attemptedWrites).toBe(0);
  const result = {
    status: "passed",
    version: "0.15.1",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    passwordMin: 10,
    passwordMax: 128,
    loginMin: 1,
    attemptedApiWrites: attemptedWrites,
    scope:
      "Public mobile registration form; isolated local E2E exercises actual account creation and admin activation",
  };
  writeFileSync(
    `${output}/result.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
