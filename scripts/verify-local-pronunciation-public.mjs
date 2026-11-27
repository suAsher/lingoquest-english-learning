import { chromium, expect } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join } from "node:path";

// Explicit production smoke: real UI registration, recording, API and local models.
// The supplied WAV files are synthetic generic test audio, not the user's voice.
// Usage: node scripts/verify-local-pronunciation-public.mjs /absolute/cases.json
// [{name, audioPath, referenceText, kind:"word"|"sentence", expectedComparison}]
// Keep the exact manifest until the operator has removed this one test account.
const BASE = "https://111.230.113.212";
const OUTPUT = "docs/design-audits/2026-11-11-pronunciation/public-local";
const MANIFEST = "/private/tmp/local-pronunciation-public-users.json";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const password = randomBytes(30).toString("base64url");
const email = `local-speech-smoke-${Date.now()}-${randomBytes(3).toString("hex")}@speech.example.test`;
const casesPath = process.argv[2];
if (!casesPath || !isAbsolute(casesPath))
  throw Error("An absolute generic-audio case manifest is required.");
const cases = JSON.parse(readFileSync(casesPath, "utf8"));
if (
  !Array.isArray(cases) ||
  !cases.length ||
  cases.length > 6 ||
  cases.some(
    (item) =>
      !item ||
      !/^[a-z0-9-]{1,50}$/.test(item.name) ||
      !isAbsolute(item.audioPath) ||
      !existsSync(item.audioPath) ||
      typeof item.referenceText !== "string" ||
      !item.referenceText.trim() ||
      item.referenceText.length > 500 ||
      !["word", "sentence"].includes(item.kind) ||
      !["matched", "review", "uncertain"].includes(item.expectedComparison),
  )
)
  throw Error("Invalid bounded test case manifest.");
if (existsSync(MANIFEST))
  throw Error("A cleanup manifest already exists; resolve that run first.");
const directory = mkdtempSync("/private/tmp/lingoquest-public-speech-");
mkdirSync(OUTPUT, { recursive: true });
writeFileSync(MANIFEST, "[]\n", { mode: 0o600, flag: "wx" });
let users = [];
let checks = [];
let stage = "preflight",
  browser;
const started = Date.now();

function paddedWav(item) {
  const file = readFileSync(item.audioPath);
  if (
    file.toString("ascii", 0, 4) !== "RIFF" ||
    file.toString("ascii", 8, 12) !== "WAVE"
  )
    throw Error("WAV required.");
  let pcm, format;
  for (let offset = 12; offset + 8 <= file.length; ) {
    const size = file.readUInt32LE(offset + 4),
      start = offset + 8;
    if (start + size > file.length) throw Error("Invalid WAV chunk.");
    const id = file.toString("ascii", offset, offset + 4);
    if (id === "fmt ") format = file.subarray(start, start + size);
    if (id === "data") pcm = file.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  if (
    !format ||
    format.length < 16 ||
    format.readUInt16LE(0) !== 1 ||
    format.readUInt16LE(2) !== 1 ||
    format.readUInt32LE(4) !== 16000 ||
    format.readUInt16LE(14) !== 16 ||
    !pcm ||
    !pcm.length ||
    pcm.length > 20 * 32000 ||
    pcm.length % 2
  )
    throw Error("Use a PCM16 mono16k generic fixture of at most20s.");
  const data = Buffer.concat([Buffer.alloc(32000), pcm, Buffer.alloc(32000)]);
  const wav = Buffer.alloc(44 + data.length);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24);
  wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(data.length, 40);
  data.copy(wav, 44);
  const path = join(directory, `${item.name}.wav`);
  writeFileSync(path, wav, { mode: 0o600 });
  return {
    path,
    captureMs: Math.ceil(data.length / 32) + 300,
    sourceSha256: sha(file),
  };
}

async function authenticate(page, first) {
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  if (first)
    await page.getByRole("button", { name: "注册新账号", exact: true }).click();
  await page.getByLabel("邮箱", { exact: true }).fill(email);
  await page.getByLabel("密码", { exact: true }).fill(password);
  if (first) {
    await page
      .getByLabel("称呼", { exact: true })
      .fill("Synthetic speech check");
    // Write the exact email before POST so cleanup still works after a lost response.
    users = [{ id: null, email }];
    writeFileSync(MANIFEST, JSON.stringify(users, null, 2) + "\n", {
      mode: 0o600,
    });
  }
  const pending = page.waitForResponse(
    (response) =>
      response
        .url()
        .endsWith(first ? "/api/auth/register" : "/api/auth/login") &&
      response.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: first ? "创建账号" : "登录", exact: true })
    .click();
  const response = await pending;
  expect(response.status()).toBe(200);
  const session = (await response.json()).data;
  expect(session.user.email).toBe(email);
  if (first) {
    users = [{ id: session.user.id, email }];
    writeFileSync(MANIFEST, JSON.stringify(users, null, 2) + "\n", {
      mode: 0o600,
    });
  } else expect(session.user.id).toBe(users[0].id);
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
}

async function screenshot(page, name, mobile) {
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 },
  );
  await page.evaluate(() => {
    if (document.querySelector("[data-synthetic-audit]")) return;
    const note = document.createElement("p");
    note.setAttribute("data-synthetic-audit", "true");
    note.textContent = "合成测试音源 · 真实浏览器录音与线上模型校验";
    note.style.cssText =
      "position:fixed;top:8px;left:8px;right:8px;z-index:2147483647;margin:0;padding:10px;background:#fff2c7;color:#5b4317;font-weight:600;overflow-wrap:anywhere;pointer-events:none";
    document.body.append(note);
  });
  const heading = page.locator(".pronunciation-feedback h4");
  await heading.evaluate((element) => {
    element.style.scrollMarginTop = "90px";
    element.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(heading).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  await page.screenshot({
    path: join(OUTPUT, `${name}-${mobile ? "mobile" : "desktop"}.png`),
    fullPage: false,
    animations: "disabled",
  });
}

async function runCase(item, index) {
  const fixture = paddedWav(item);
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-audio-capture=${fixture.path}%noloop`,
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
    serviceWorkers: "block",
    permissions: ["microphone"],
  });
  if (index === 0) {
    for (const [path, file] of [
      ["/", "index.html"],
      ["/sw.js", "sw.js"],
    ]) {
      const response = await context.request.get(`${BASE}${path}`);
      expect(response.status()).toBe(200);
      expect(sha(await response.body())).toBe(
        sha(readFileSync(`dist/${file}`)),
      );
    }
    const health = await context.request.get(`${BASE}/api/health`);
    expect((await health.json()).data.version).toBe("0.16.0");
  }
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  expect(await page.evaluate(() => isSecureContext)).toBe(true);
  await authenticate(page, index === 0);
  stage = `create generic script ${item.name}`;
  await page
    .getByRole("button", { name: "我的讲稿", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page
    .getByLabel("讲稿标题", { exact: true })
    .fill(`Synthetic audio ${item.name}`);
  await page
    .getByLabel("英文原稿", { exact: true })
    .fill(item.kind === "word" ? `${item.referenceText}.` : item.referenceText);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  if (item.kind === "word")
    await page
      .getByRole("button", {
        name: `练习单词：${item.referenceText}`,
        exact: true,
      })
      .click();
  const panel = page.getByRole("region", { name: "跟读校验", exact: true });
  await expect(panel.getByRole("checkbox")).toHaveAccessibleName(
    /上传到本站服务器/,
  );
  await expect(
    panel.getByRole("button", { name: "开始跟读", exact: true }),
  ).toBeDisabled();
  await panel.getByRole("checkbox").check();
  stage = `capture and assess ${item.name}`;
  let calls = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/me/pronunciation/assess")) calls++;
  });
  await panel.getByRole("button", { name: "开始跟读", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "结束校验", exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(fixture.captureMs);
  const assessment = page.waitForResponse(
    (response) => response.url().endsWith("/api/me/pronunciation/assess"),
    { timeout: 70000 },
  );
  const inferenceStart = Date.now();
  await panel.getByRole("button", { name: "结束校验", exact: true }).click();
  const response = await assessment;
  const inferenceMs = Date.now() - inferenceStart;
  expect(response.status()).toBe(200);
  const data = (await response.json()).data;
  console.log(JSON.stringify({ case: item.name, provider: data?.provider,
    outcome: data?.comparison?.status }));
  expect(data.provider).toBe("local");
  expect(data.kind).toBe(item.kind);
  expect(data.referenceText).toBe(item.referenceText);
  expect(data.comparison.method).toBe("phoneme-comparison-v1");
  expect(data.comparison.status).toBe(item.expectedComparison);
  expect(Object.values(data.scores).every((value) => value === null)).toBe(
    true,
  );
  expect(data.words.every((word) => word.accuracy === null)).toBe(true);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const feedback = panel.getByRole("region", {
    name: "发音校验结果",
    exact: true,
  });
  await expect(feedback).toBeVisible();
  await expect(feedback.locator(".pronunciation-scores")).toHaveCount(0);
  await expect(feedback).not.toContainText("/ 100");
  await screenshot(page, item.name, false);
  await screenshot(page, item.name, true);
  expect(calls).toBe(1);
  checks = [
    ...checks,
    {
      name: item.name,
      kind: item.kind,
      referenceText: item.referenceText,
      recognizedText: data.recognizedText,
      comparison: data.comparison,
      words: data.words,
      heading: await feedback.getByRole("heading").textContent(),
      inferenceMs,
      calls,
      sourceSha256: fixture.sourceSha256,
    },
  ];
  await browser.close();
  browser = undefined;
}

try {
  for (const [index, item] of cases.entries()) {
    stage = `start ${item.name}`;
    await runCase(item, index);
  }
  const result = {
    status: "passed",
    version: "0.16.0",
    trustedTls: true,
    indexAndServiceWorkerMatchBuild: true,
    audioSource:
      "synthetic generic fixture through native Chrome microphone/MediaRecorder; real production API and local models; no assessment mocks",
    scope:
      "Pipeline regression only, not human pronunciation-quality validation or physical mobile-device testing.",
    accountCount: users.length,
    checks,
    durationMs: Date.now() - started,
    cleanupManifest: MANIFEST,
  };
  writeFileSync(
    join(OUTPUT, "result.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(
    JSON.stringify({
      status: result.status,
      cases: checks.length,
      durationMs: result.durationMs,
      cleanupManifest: MANIFEST,
    }),
  );
} catch (error) {
  // Do not serialize Playwright errors with possible password/session/response content.
  const result = {
    status: "failed",
    stage,
    error: error.name,
    completedChecks: checks,
    accountCount: users.length,
    durationMs: Date.now() - started,
    cleanupManifest: MANIFEST,
  };
  writeFileSync(
    join(OUTPUT, "result.json"),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.error(
    JSON.stringify({
      status: result.status,
      stage,
      error: error.name,
      cleanupManifest: MANIFEST,
    }),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
