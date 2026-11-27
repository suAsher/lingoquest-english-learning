import { chromium, expect } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-script-recovery/public";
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
  await context.addInitScript(() => {
    const synth = window.speechSynthesis;
    const original = synth.speak.bind(synth);
    window.__readings = [];
    window.__injectedFailure = null;
    synth.speak = (utterance) => {
      const injected = window.__injectedFailure;
      window.__injectedFailure = null;
      const item = {
        text: utterance.text,
        voice: utterance.voice?.name,
        uri: utterance.voice?.voiceURI,
        local: utterance.voice?.localService,
        rate: utterance.rate,
        injected: Boolean(injected),
        started: false,
        ended: false,
        error: null,
      };
      window.__readings.push(item);
      utterance.addEventListener("start", () => {
        item.started = true;
      });
      utterance.addEventListener("end", () => {
        item.ended = true;
      });
      utterance.addEventListener("error", (event) => {
        item.error = event.error;
      });
      if (injected) {
        // This single failure is simulated. The subsequent alternate voice is native.
        setTimeout(
          () =>
            utterance.dispatchEvent(
              new SpeechSynthesisErrorEvent("error", {
                utterance,
                error: injected,
              }),
            ),
          10,
        );
      } else original(utterance);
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
    .fill("Playback recovery check");
  const sentence = "Technical account managers help customers.";
  await page.getByLabel("英文原稿", { exact: true }).fill(sentence);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await page
    .getByRole("button", { name: "练习单词：Technical", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "单词跟读", exact: true });
  for (const [button, text] of [
    ["听这个词", "Technical"],
    ["慢速听词", "Technical"],
    ["放回原句听", sentence],
  ]) {
    const count = await page.evaluate(() => window.__readings.length);
    await panel.getByRole("button", { name: button, exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.__readings.length))
      .toBe(count + 1);
    await expect
      .poll(() => page.evaluate(() => window.__readings.at(-1).ended), {
        timeout: 25000,
      })
      .toBe(true);
    const reading = await page.evaluate(() => window.__readings.at(-1));
    expect(reading.text).toBe(text);
    expect(reading.started).toBe(true);
    expect(reading.injected).toBe(false);
    expect(reading.error).toBeNull();
  }
  // Known fault injection checks recovery; it does not reproduce the user's unknown error.
  await page.evaluate(() => {
    window.__injectedFailure = "voice-unavailable";
  });
  await panel.getByRole("button", { name: "听这个词", exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__readings.length))
    .toBe(5);
  await expect
    .poll(() => page.evaluate(() => window.__readings.at(-1).ended), {
      timeout: 25000,
    })
    .toBe(true);
  const [failed, recovered] = await page.evaluate(() =>
    window.__readings.slice(-2),
  );
  expect(failed.error).toBe("voice-unavailable");
  expect(failed.injected).toBe(true);
  expect(recovered.injected).toBe(false);
  expect(recovered.started).toBe(true);
  expect(recovered.error).toBeNull();
  expect(recovered.local).toBe(true);
  expect(recovered.uri).not.toBe(failed.uri);
  expect(recovered.text).toBe(failed.text);
  await expect(page.getByText(/本次改用/)).toContainText(recovered.voice);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.screenshot({
    path: `${output}/recovery-desktop.png`,
    fullPage: true,
  });
  await page.evaluate(() => {
    window.__injectedFailure = "not-allowed";
  });
  await panel.getByRole("button", { name: "听这个词", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("not-allowed");
  await expect(page.getByRole("alert")).toContainText("浏览器");
  const deniedCount = await page.evaluate(() => window.__readings.length);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__readings.length)).toBe(deniedCount);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `${output}/error-mobile.png`, fullPage: true });
  expect(blockedWrites).toBe(0);
  const result = {
    status: "passed",
    frontendVersion: "0.15.5",
    apiVersion: "0.15.2",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    readings: await page.evaluate(() => window.__readings),
    blockedApiWrites: blockedWrites,
    scope:
      "Isolated guest; real Mac Chrome normal/slow/context audio and real alternate voice after one injected voice-unavailable error. Permission denial simulated. User's original native error remains unknown; no perceptual pronunciation claim.",
  };
  writeFileSync(
    `${output}/result.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
