import { chromium, expect } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-password-only/public";
const activationFile = process.argv[2];
if (!activationFile)
  throw new Error("Provide the private owner activation file path.");
const raw = readFileSync(activationFile, "utf8");
const url = (raw.match(/https:\/\/[^\s]+/g) ?? [])
  .map((value) => new URL(value))
  .find(
    (value) =>
      value.origin === base && value.hash.startsWith("#/activate?token="),
  );
const token = new URLSearchParams(url?.hash.split("?")[1] ?? "").get("token");
if (!token) throw new Error("Invalid activation file.");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  let prepareRequests = 0;
  let blockedWrites = 0;
  await context.route("**/api/**", async (route) => {
    const request = route.request();
    if (["GET", "HEAD"].includes(request.method())) await route.continue();
    else if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/auth/activation/prepare" &&
      prepareRequests === 0
    ) {
      prepareRequests += 1;
      await route.continue();
    } else {
      blockedWrites += 1;
      await route.abort();
    }
  });
  for (const [path, file] of [
    ["/", "index.html"],
    ["/sw.js", "sw.js"],
  ]) {
    const response = await context.request.get(`${base}${path}`);
    expect(response.status()).toBe(200);
    expect(sha(await response.body())).toBe(sha(readFileSync(`dist/${file}`)));
  }
  const health = await context.request.get(`${base}/api/health`);
  expect(health.status()).toBe(200);
  expect((await health.json()).data.version).toBe("0.15.2");
  const page = await context.newPage();
  await page.goto(`${base}/#/activate`, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await page.getByLabel("激活令牌", { exact: true }).fill(token);
  const preparedResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/auth/activation/prepare",
  );
  await page.getByRole("button", { name: "验证激活邀请", exact: true }).click();
  const response = await preparedResponse;
  expect(response.status()).toBe(200);
  const data = (await response.json()).data;
  // Only inspect response shape; never log the private link or account identity.
  expect(Object.keys(data).sort()).toEqual(["email", "name", "role"]);
  expect(data.role).toBe("superadmin");
  await expect(
    page.getByRole("button", { name: "激活账号", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("设置密码", { exact: true })).toHaveAttribute(
    "minlength",
    "10",
  );
  await expect(page.getByLabel("动态验证码", { exact: true })).toHaveCount(0);
  await expect(page.locator(".account-secret")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  expect(prepareRequests).toBe(1);
  expect(blockedWrites).toBe(0);
  const result = {
    status: "passed",
    version: "0.15.2",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    ownerInvitationValid: true,
    passwordMin: 10,
    activationRequiresTotp: false,
    exposesSetupSecret: false,
    prepareRequests,
    blockedWrites,
    scope:
      "Owner invitation preparation only; no activation, password choice, account creation or credential reset; private data not captured in screenshots",
  };
  writeFileSync(
    `${output}/result.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result));
} catch {
  // Browser failures can contain input values or URLs; keep credentials out of logs.
  console.error(
    "Public password-only verification failed; inspect locally without logging credentials.",
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
