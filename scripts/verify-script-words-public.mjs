import { chromium, expect } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = "https://111.230.113.212";
const output = "docs/design-audits/2026-11-11-script-words/public";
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
        text: utterance.text,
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
  const original = "Technical account managers help customers.";
  await page.goto(`${base}/#/scripts`, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page
    .getByLabel("讲稿标题", { exact: true })
    .fill("Word practice check");
  await page.getByLabel("英文原稿", { exact: true }).fill(original);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(page.getByLabel("当前练习句子", { exact: true })).toHaveText(
    original,
  );
  await page
    .getByRole("button", { name: "练习单词：Technical", exact: true })
    .click();
  const wordPanel = page.getByRole("region", { name: "单词跟读", exact: true });
  await expect(
    wordPanel.getByRole("heading", { name: "Technical", exact: true }),
  ).toBeVisible();
  await expect(wordPanel).toContainText("TECH-ni-cal");
  await expect(wordPanel).toContainText("美式音标参考");
  const readings = [];
  for (const [button, text] of [
    ["听这个词", "Technical"],
    ["慢速听词", "Technical"],
    ["放回原句听", original],
  ]) {
    const before = await page.evaluate(() => window.__voiceCheck.length);
    await wordPanel.getByRole("button", { name: button, exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.__voiceCheck.length))
      .toBe(before + 1);
    await expect
      .poll(() => page.evaluate(() => window.__voiceCheck.at(-1)?.ended), {
        timeout: 25000,
      })
      .toBe(true);
    const played = await page.evaluate(() => window.__voiceCheck.at(-1));
    expect(played.text).toBe(text);
    expect(played.name).toContain("Samantha");
    expect(played.started).toBe(true);
    expect(played.error).toBe(null);
    readings.push(played);
  }
  expect(readings[1].rate).toBeLessThan(readings[0].rate);
  await page
    .getByRole("button", { name: "转写与文字核对", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "核对文字", exact: true })
    .fill("account");
  await wordPanel
    .getByRole("button", { name: "返回整句练习", exact: true })
    .click();
  await expect(wordPanel).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("先保留本次录音或转写");
  await page.getByRole("button", { name: "继续当前练习", exact: true }).click();
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  const comparison = page.getByRole("region", {
    name: "文字核对结果",
    exact: true,
  });
  await expect(comparison).toContainText("文字与所选词存在差异");
  await expect(comparison).toContainText("手动文字核对");
  await page
    .getByRole("textbox", { name: "核对文字", exact: true })
    .fill("technical");
  await page.getByRole("button", { name: "核对这段文字", exact: true }).click();
  await expect(comparison).toContainText("文字与所选词一致");
  await expect(comparison).toContainText("不是发音评分");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出讲稿", exact: true }).click();
  const download = await downloading;
  const exported = JSON.parse(readFileSync(await download.path(), "utf8"));
  expect(exported.script.study.attempts).toHaveLength(0);
  expect(exported.script.study.sentenceChecks).toHaveLength(0);
  await page.screenshot({
    path: `${output}/word-practice-desktop.png`,
    fullPage: true,
    animations: "disabled",
  });
  await wordPanel
    .getByRole("button", { name: "返回整句练习", exact: true })
    .click();
  await expect(wordPanel).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "听这一句", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "练习单词：account", exact: true })
    .click();
  await expect(wordPanel).toContainText("ac-COUNT");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `${output}/word-practice-mobile.png`,
    fullPage: true,
    animations: "disabled",
  });
  expect(blockedWrites).toBe(0);
  const result = {
    status: "passed",
    frontendVersion: "0.15.4",
    apiVersion: "0.15.2",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    nativeSpeech: readings,
    originalTextPreserved: true,
    dirtyWordDraftProtected: true,
    wordComparisonExcludedFromSentenceHistory: true,
    blockedApiWrites: blockedWrites,
    scope:
      "Real Mac Chrome native word/slow/context TTS and manual textual comparison in isolated guest state; no microphone capture or claim of pronunciation assessment",
  };
  writeFileSync(
    `${output}/result.json`,
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
