import { chromium, expect } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-script-voices/public";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: "block",
  });
  let blockedWrites = 0;
  await context.route("**/api/**", async (route) => {
    if (["GET", "HEAD"].includes(route.request().method()))
      await route.continue();
    else {
      blockedWrites += 1;
      await route.abort();
    }
  });
  // Observe the real native speech engine. Do not replace its voices or audio events.
  await context.addInitScript(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const original = synth.speak.bind(synth);
    window.__voiceCheck = [];
    synth.speak = (utterance) => {
      const item = {
        name: utterance.voice?.name ?? null,
        lang: utterance.voice?.lang ?? null,
        rate: utterance.rate,
        started: false,
        ended: false,
        error: null,
      };
      window.__voiceCheck.push(item);
      utterance.addEventListener("start", () => {
        item.started = true;
      });
      utterance.addEventListener("end", () => {
        item.ended = true;
      });
      utterance.addEventListener("error", (event) => {
        item.error = event.error;
      });
      original(utterance);
    };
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
  await page.goto(`${base}/#/scripts`, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page
    .getByLabel("讲稿标题", { exact: true })
    .fill("Voice quality check");
  await page
    .getByLabel("英文原稿", { exact: true })
    .fill("Hello everyone. Good morning.");
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  const picker = page.getByRole("combobox", { name: "朗读声音", exact: true });
  await expect(picker).toBeVisible();
  await expect.poll(() => picker.locator("option").count()).toBeGreaterThan(1);
  const options = await picker
    .locator("option")
    .evaluateAll((items) =>
      items.map((item) => ({ value: item.value, label: item.textContent })),
    );
  expect(
    options.some((item) => /\b(Albert|Bahh|Zarvox|Boing)\b/.test(item.label)),
  ).toBe(false);
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__voiceCheck.at(-1)?.ended), {
      timeout: 25000,
    })
    .toBe(true);
  const first = await page.evaluate(() => window.__voiceCheck.at(-1));
  expect(first.name).toContain("Samantha");
  expect(first.started).toBe(true);
  expect(first.error).toBe(null);
  const alternate = options.find(
    (item) => item.value && /^Daniel\b/.test(item.label),
  );
  expect(alternate).toBeTruthy();
  await picker.selectOption(alternate.value);
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__voiceCheck.at(-1)?.ended), {
      timeout: 25000,
    })
    .toBe(true);
  const second = await page.evaluate(() => window.__voiceCheck.at(-1));
  expect(second.name).toContain("Daniel");
  expect(second.started).toBe(true);
  expect(second.error).toBe(null);
  await page.screenshot({
    path: `${output}/voice-controls-desktop.png`,
    fullPage: true,
    animations: "disabled",
  });
  await page.reload();
  await page
    .getByRole("button", { name: "打开讲稿：Voice quality check", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "朗读声音", exact: true }),
  ).toHaveValue(alternate.value);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `${output}/voice-controls-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  expect(blockedWrites).toBe(0);
  const result = {
    status: "passed",
    frontendVersion: "0.15.3",
    apiVersion: "0.15.2",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    actualNativeSpeech: [first, second],
    preferenceSurvivesReload: true,
    blockedApiWrites: blockedWrites,
    scope:
      "Real Mac Chrome voice identity and native start/end events with generic guest text; no claim of perceptual or phone audio quality assessment",
  };
  writeFileSync(
    `${output}/result.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
