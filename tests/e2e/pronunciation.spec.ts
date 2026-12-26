import { test, expect, type Page, type Route } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import type {
  PronunciationRequest,
  PronunciationResult,
} from "../../src/pronunciation/types";
import { installScriptSpeech, speechState } from "./helpers/script-media";

// Provider responses below are explicitly simulated. Browser microphone capture,
// MediaRecorder, decoding and WAV resampling use Chrome's synthetic audio device.
// These tests do not establish acoustic grading accuracy or call Azure.
const TEXT = "Technical account managers help customers.";
const PASSWORD = "Local pronunciation river practice 2026!";
const AUDIT = "docs/design-audits/2026-11-11-pronunciation";
const capabilities = {
  enabled: true,
  reason: null,
  provider: "azure",
  locale: "en-US",
  maxSeconds: 30,
  maxReferenceChars: 500,
  maxWords: 60,
  consentVersion: "azure-pronunciation-v1",
};

function resultFor(
  input: PronunciationRequest,
  clear = false,
): PronunciationResult {
  return {
    id: input.requestId,
    provider: "azure",
    locale: "en-US",
    referenceText: input.referenceText,
    recognizedText: input.referenceText,
    kind: input.kind,
    status: "assessed",
    scores: {
      accuracy: clear ? 95 : 67,
      completeness: input.kind === "sentence" ? 100 : null,
      fluency: input.kind === "sentence" ? 85 : null,
      pronunciation: clear ? 95 : 74,
    },
    words: input.referenceText
      .replace(/[.!?]/g, "")
      .split(/\s+/)
      .map((word, i) => ({
        word,
        accuracy: clear || i > 0 ? 95 : 45,
        errorType: clear || i > 0 ? "None" : "Mispronunciation",
        phonemes: [{ phoneme: "t", accuracy: clear || i > 0 ? 95 : 45 }],
      })),
  };
}

function verifyWav(input: PronunciationRequest, provider = "azure") {
  expect(input.consentVersion).toBe(`${provider}-pronunciation-v1`);
  expect(input.requestId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );
  const wav = Buffer.from(input.audioBase64, "base64");
  expect(wav.subarray(0, 4).toString()).toBe("RIFF");
  expect(wav.subarray(8, 12).toString()).toBe("WAVE");
  expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
  expect(wav.readUInt16LE(20)).toBe(1);
  expect(wav.readUInt16LE(22)).toBe(1);
  expect(wav.readUInt32LE(24)).toBe(16000);
  expect(wav.readUInt16LE(34)).toBe(16);
  expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
  const seconds = (wav.length - 44) / 32000;
  expect(seconds).toBeGreaterThan(0.5);
  expect(seconds).toBeLessThanOrEqual(30);
  expect(wav.subarray(44).some((sample) => sample !== 0)).toBe(true);
}

async function microphoneState(page: Page) {
  return page.evaluate(() => {
    const state = (
      window as unknown as {
        __assessmentCapture: { calls: number; streams: MediaStream[] };
      }
    ).__assessmentCapture;
    return {
      calls: state.calls,
      active: state.streams
        .flatMap((stream) => stream.getTracks())
        .filter((track) => track.readyState === "live").length,
    };
  });
}

async function setup(
  page: Page,
  suffix: string,
  options: {
    enabled?: boolean;
    provider?: "azure" | "local";
    respond?: (
      route: Route,
      input: PronunciationRequest,
      count: number,
    ) => Promise<void>;
  } = {},
) {
  const requests: PronunciationRequest[] = [];
  await installScriptSpeech(page);
  await page.addInitScript(() => {
    const media = navigator.mediaDevices;
    const original = media.getUserMedia.bind(media);
    const state = { calls: 0, streams: [] as MediaStream[] };
    Object.defineProperty(window, "__assessmentCapture", { value: state });
    media.getUserMedia = async (constraints) => {
      state.calls += 1;
      const stream = await original(constraints);
      state.streams.push(stream);
      return stream;
    };
  });
  await page.route("**/api/me/pronunciation/capabilities", (route) =>
    route.fulfill({
      json: {
        success: true,
        data: {
          ...capabilities,
          provider: options.provider ?? "azure",
          consentVersion: `${options.provider ?? "azure"}-pronunciation-v1`,
          enabled: options.enabled !== false,
          reason: options.enabled === false ? "not_configured" : null,
        },
      },
    }),
  );
  await page.route("**/api/me/pronunciation/assess", async (route) => {
    const input = route.request().postDataJSON() as PronunciationRequest;
    expect(route.request().headers()["x-account-id"]).toBeTruthy();
    expect(route.request().headers()["x-csrf-token"]).toBeTruthy();
    requests.push(input);
    verifyWav(input, options.provider ?? "azure");
    if (options.respond) await options.respond(route, input, requests.length);
    else
      await route.fulfill({
        json: { success: true, data: resultFor(input, requests.length > 1) },
      });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "登录 / 注册", exact: true }).click();
  await page.getByRole("tab", { name: "注册", exact: true }).click();
  await page
    .getByLabel("账号名", { exact: true })
    .fill(`say_${suffix.replace(/\W/g, "_")}`.slice(0, 20));
  await page.getByLabel("设置密码", { exact: true }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: /我已阅读并同意/ }).check();
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "请保存你的找回码" }),
  ).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "进入学习", exact: true }).click();
  await expect(page.getByText("云端已同步", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "我的讲稿", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page.getByLabel("讲稿标题", { exact: true }).fill("Assessment example");
  await page.getByLabel("英文原稿", { exact: true }).fill(TEXT);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  const panel = page.getByRole("region", { name: "跟读校验", exact: true });
  await expect(panel).toBeVisible();
  return { requests, panel };
}

async function recordAndFinish(page: Page, provider = "azure") {
  const panel = page.getByRole("region", { name: "跟读校验", exact: true });
  const finish = provider === "local" ? "结束校验" : "结束并评测";
  await panel.getByRole("button", { name: /^(开始跟读|再读一次)$/ }).click();
  await expect(
    panel.getByRole("button", { name: finish, exact: true }),
  ).toBeVisible();
  await expect.poll(async () => (await microphoneState(page)).active).toBe(1);
  // A real elapsed second gives the synthetic device enough audio to encode.
  await page.waitForTimeout(1200);
  await panel.getByRole("button", { name: finish, exact: true }).click();
}

async function simulatedScreenshot(page: Page, name: string, mobile = false) {
  mkdirSync(AUDIT, { recursive: true });
  await page.setViewportSize(
    mobile ? { width: 390, height: 844 } : { width: 1440, height: 1080 },
  );
  await page.evaluate(() => {
    if (document.querySelector("[data-simulated-audit]")) return;
    const note = document.createElement("p");
    note.setAttribute("data-simulated-audit", "true");
    note.textContent = "模拟评测返回，仅验证界面；录音使用合成麦克风。";
    note.style.cssText =
      "position:fixed;top:8px;left:8px;right:8px;z-index:2147483647;margin:0;padding:10px;background:#fff2c7;color:#5b4317;font-weight:600;overflow-wrap:anywhere;pointer-events:none;";
    document.body.append(note);
  });
  const heading = page.locator(
    name.includes("feedback")
      ? ".pronunciation-feedback h4"
      : ".pronunciation-practice h3",
  );
  await heading.evaluate((element) => {
    (element as HTMLElement).style.scrollMarginTop = "90px";
    element.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(heading).toBeInViewport();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    )
    .toBeLessThanOrEqual(0);
  await page.screenshot({
    path: `${AUDIT}/simulated-${name}-${mobile ? "mobile" : "desktop"}.png`,
    fullPage: false,
    animations: "disabled",
  });
}

test("consented sentence audio is assessed once, then a flagged word can be retried without invented history", async ({
  page,
}) => {
  const { panel, requests } = await setup(page, "word-retry");
  await expect(
    panel.getByRole("button", { name: "开始跟读", exact: true }),
  ).toBeDisabled();
  expect(await microphoneState(page)).toEqual({ calls: 0, active: 0 });
  await panel.getByRole("button", { name: "听示范", exact: true }).click();
  expect((await speechState(page)).spoken.at(-1)?.text).toBe(TEXT);
  await page.evaluate(() =>
    (
      window as unknown as { __scriptSpeech: { finishSpeech(): void } }
    ).__scriptSpeech.finishSpeech(),
  );
  await panel.getByRole("checkbox").check();
  await recordAndFinish(page);
  const feedback = panel.getByRole("region", {
    name: "发音校验结果",
    exact: true,
  });
  await expect(feedback).toContainText("建议重练");
  await expect(feedback).toContainText("发音需要重练");
  expect(requests).toHaveLength(1);
  expect(requests[0].referenceText).toBe(TEXT);
  expect(requests[0].kind).toBe("sentence");
  await expect.poll(async () => (await microphoneState(page)).active).toBe(0);
  await simulatedScreenshot(page, "controls");
  await simulatedScreenshot(page, "feedback");
  await simulatedScreenshot(page, "controls", true);
  await simulatedScreenshot(page, "feedback", true);
  await page.setViewportSize({ width: 1440, height: 1080 });
  await feedback
    .getByRole("button", { name: "重练 Technical", exact: true })
    .click();
  await expect(panel).toContainText("当前跟读：Technical");
  await recordAndFinish(page);
  await expect(feedback).toContainText("本次较清楚");
  expect(requests).toHaveLength(2);
  expect(requests[1].referenceText).toBe("Technical");
  expect(requests[1].kind).toBe("word");
  expect(requests[1].requestId).not.toBe(requests[0].requestId);
  await expect(feedback.getByText("连贯性", { exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "返回原句", exact: true }).click();
  await expect(panel).toContainText(TEXT);
  await expect(feedback).toHaveCount(0);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出讲稿", exact: true }).click();
  const downloaded = await downloadPromise;
  const exported = JSON.parse(readFileSync((await downloaded.path())!, "utf8"));
  expect(exported.script.study.attempts).toEqual([]);
  expect(exported.script.study.sentenceChecks).toEqual([]);
});

test("an unconfigured assessment service never opens the microphone or returns a fake grade", async ({
  page,
}) => {
  const { panel, requests } = await setup(page, "unconfigured", {
    enabled: false,
  });
  await expect(panel).toContainText("发音校验服务尚未启用");
  await expect(
    panel.getByRole("button", { name: "开始跟读", exact: true }),
  ).toHaveCount(0);
  expect(await microphoneState(page)).toEqual({ calls: 0, active: 0 });
  expect(requests).toHaveLength(0);
  await expect(
    panel.getByRole("region", { name: "发音校验结果", exact: true }),
  ).toHaveCount(0);
  await simulatedScreenshot(page, "unconfigured");
});

test("provider failure has no fabricated success or automatic re-submission", async ({
  page,
}) => {
  const { panel, requests } = await setup(page, "provider-failure", {
    respond: (route) =>
      route.fulfill({
        status: 503,
        json: {
          success: false,
          error: { code: "PRONUNCIATION_UNAVAILABLE", message: "Unavailable" },
        },
      }),
  });
  await panel.getByRole("checkbox").check();
  await recordAndFinish(page);
  await expect(panel.getByRole("alert")).toContainText("发音校验服务暂不可用");
  await expect(
    panel.getByRole("region", { name: "发音校验结果", exact: true }),
  ).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(1);
  expect((await microphoneState(page)).active).toBe(0);
});

test("hiding a page during capture discards audio instead of submitting after onstop", async ({
  page,
}) => {
  const { panel, requests } = await setup(page, "hidden-capture");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "开始跟读", exact: true }).click();
  await expect.poll(async () => (await microphoneState(page)).active).toBe(1);
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async () => (await microphoneState(page)).active).toBe(0);
  await expect(panel).toContainText("未完成的录音不会继续提交");
  await page.waitForTimeout(500);
  expect(requests).toHaveLength(0);
  await expect(
    panel.getByRole("region", { name: "发音校验结果", exact: true }),
  ).toHaveCount(0);
});

function localResultFor(
  input: PronunciationRequest,
  status: "matched" | "review" | "uncertain",
): PronunciationResult {
  return {
    id: input.requestId,
    provider: "local",
    locale: "en-US",
    referenceText: input.referenceText,
    recognizedText: status === "uncertain" ? "" : input.referenceText,
    kind: input.kind,
    status: status === "uncertain" ? "unrecognized" : "assessed",
    scores: {
      accuracy: null,
      completeness: null,
      fluency: null,
      pronunciation: null,
    },
    comparison: { status, method: "phoneme-comparison-v1" },
    words:
      status === "uncertain"
        ? []
        : input.referenceText
            .replace(/[.!?]/g, "")
            .split(/\s+/)
            .map((word, i) => ({
              word,
              accuracy: null,
              errorType:
                status === "review" && i === 0 ? "Mispronunciation" : "None",
              phonemes: [],
              comparison: {
                status: status === "review" && i === 0 ? "review" : "matched",
                expected: ["t", "ɛ", "k"],
                heard: ["t", status === "review" && i === 0 ? "ɪ" : "ɛ", "k"],
              },
            })),
  };
}

test("local acoustic feedback supports word retry and abstention without numeric grades or invented history", async ({
  page,
}) => {
  const { panel, requests } = await setup(page, "local-word-retry", {
    provider: "local",
    respond: (route, input, count) =>
      route.fulfill({
        json: {
          success: true,
          data: localResultFor(
            input,
            count === 1 ? "review" : count === 2 ? "matched" : "uncertain",
          ),
        },
      }),
  });
  await expect(
    panel.getByRole("button", { name: "开始跟读", exact: true }),
  ).toBeDisabled();
  await expect(panel.getByRole("checkbox")).toHaveAccessibleName(
    /上传到本站服务器/,
  );
  await expect(panel.getByRole("checkbox")).not.toHaveAccessibleName(/Azure/);
  await panel.getByRole("checkbox").check();
  await recordAndFinish(page, "local");
  const feedback = panel.getByRole("region", {
    name: "发音校验结果",
    exact: true,
  });
  await expect(
    feedback.getByRole("heading", { name: "这些地方再读一遍", exact: true }),
  ).toBeVisible();
  await expect(feedback).toContainText("读音可能有差异");
  await expect(feedback).toContainText("参考读音");
  await expect(feedback).toContainText("模型听到的声音");
  await expect(feedback).not.toContainText("/ 100");
  await expect(feedback.locator(".pronunciation-scores")).toHaveCount(0);
  await simulatedScreenshot(page, "local-feedback");
  await simulatedScreenshot(page, "local-feedback", true);
  await page.setViewportSize({ width: 1440, height: 1080 });
  await feedback
    .getByRole("button", { name: "重练 Technical", exact: true })
    .click();
  await expect(panel).toContainText("当前跟读：Technical");
  await recordAndFinish(page, "local");
  await expect(
    feedback.getByRole("heading", { name: "本次读音匹配", exact: true }),
  ).toBeVisible();
  expect(requests[1].referenceText).toBe("Technical");
  expect(requests[1].kind).toBe("word");
  await expect(feedback).not.toContainText("/ 100");
  await recordAndFinish(page, "local");
  await expect(
    feedback.getByRole("heading", { name: "本次暂无法判断", exact: true }),
  ).toBeVisible();
  await expect(feedback).not.toContainText("本次读音匹配");
  await expect(feedback).not.toContainText("/ 100");
  expect(requests).toHaveLength(3);
  expect(new Set(requests.map((request) => request.requestId)).size).toBe(3);
  await expect.poll(async () => (await microphoneState(page)).active).toBe(0);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出讲稿", exact: true }).click();
  const downloaded = await downloadPromise;
  const exported = JSON.parse(readFileSync((await downloaded.path())!, "utf8"));
  expect(exported.script.study.attempts).toEqual([]);
  expect(exported.script.study.sentenceChecks).toEqual([]);
});
