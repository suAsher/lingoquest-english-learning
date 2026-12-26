import { openLearners } from "./helpers/navigation";
import { currentXP } from "./helpers/navigation";
import { navigate } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, chromium, type Page } from "@playwright/test";
import { learningUnits } from "../../src/path";
import {
  createInitialProgress,
  completeLesson,
} from "../../src/learning/engine";
import {
  STORAGE_KEY,
  PREVIOUS_V2_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
} from "../../src/learning/storage";
const unit = learningUnits[0];
async function nav(page: Page, name: string) {
  await navigate(page, name);
}
async function answerCheck(page: Page, index: number) {
  const exercise = unit.course.checks[index];
  const dialog = page.getByRole("dialog");
  if (exercise.type === "build")
    for (const token of exercise.options)
      await dialog
        .locator(".activity-word-bank button:not(:disabled)")
        .getByText(token, { exact: true })
        .first()
        .click();
  else {
    if (exercise.type === "listen")
      await dialog.getByRole("button", { name: "无法播放？查看原句" }).click();
    await dialog
      .locator(".activity-choice-list")
      .getByRole("button", { name: exercise.answer, exact: false })
      .click();
  }
  await dialog.getByRole("button", { name: "检查答案" }).click();
  if (index < unit.course.checks.length - 1)
    await dialog.getByRole("button", { name: "继续练习" }).click();
}
async function finishCourse(page: Page) {
  const dialog = page.getByRole("dialog");
  for (let index = 0; index < unit.course.slides.length; index++)
    await dialog
      .getByRole("button", {
        name:
          index === unit.course.slides.length - 1 ? "开始小练习" : "继续学一点",
      })
      .click();
  for (let index = 0; index < unit.course.checks.length; index++)
    await answerCheck(page, index);
  await expect(
    dialog.getByRole("heading", { name: "这个表达，现在会用了。" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "带着这个表达，继续探索" }).click();
}
async function finishScenario(page: Page, start = 0) {
  const dialog = page.getByRole("dialog");
  for (let index = start; index < unit.scenario.steps.length; index++) {
    const step = unit.scenario.steps[index];
    if (step.acceptedAnswers?.length)
      await dialog.getByLabel("用英语回应").fill(step.acceptedAnswers[0]);
    else
      await dialog
        .getByRole("button", {
          name: step.options.find((o) => o.correct)!.text,
          exact: true,
        })
        .click();
    await dialog.getByRole("button", { name: "确认回应" }).click();
    if (index < unit.scenario.steps.length - 1)
      await dialog.getByRole("button", { name: "继续对话" }).click();
  }
  await expect(
    dialog.getByRole("heading", { name: "这段对话，你做到了。" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "带着这个表达，继续探索" }).click();
}

test("a foundation unit joins vocabulary, comprehension, typed communication and real plan progress", async ({
  page,
}, testInfo) => {
  await page.goto("/?view=feed");
  await nav(page, "开口计划");
  await expect(
    page.getByRole("button", { name: `第1单元：${unit.title}` }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("progressbar", { name: "开口计划完成单元" }),
  ).toHaveAttribute("aria-valuenow", "0");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const quickStart = page.getByRole("button", {
    name: "开始推荐练习",
    exact: true,
  });
  if (testInfo.project.name === "mobile") {
    const startBox = await quickStart.boundingBox();
    const navigation = await page.locator(".sidebar").boundingBox();
    expect(startBox!.y + startBox!.height).toBeLessThan(navigation!.y);
  }
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-learning-path.png`,
    animations: "disabled",
  });
  await quickStart.click();
  await finishCourse(page);
  await expect.poll(() => currentXP(page)).toBe("15");
  await expect(
    page.getByRole("progressbar", { name: "开口计划完成单元" }),
  ).toHaveAttribute("aria-valuenow", "0");
  await page
    .getByRole("button", { name: "练习本单元对话", exact: true })
    .click();
  await finishScenario(page);
  await expect.poll(() => currentXP(page)).toBe("35");
  await expect(
    page.getByRole("progressbar", { name: "开口计划完成单元" }),
  ).toHaveAttribute("aria-valuenow", "1");
  await page.reload();
  await nav(page, "开口计划");
  await expect(
    page.getByRole("button", { name: `第2单元：${learningUnits[1].title}` }),
  ).toHaveAttribute("aria-pressed", "true");
  await nav(page, "记忆背包");
  await expect(page.locator(".word-card")).toHaveCount(6);
  await expect(
    page
      .locator(".vocabulary-evidence>div")
      .filter({ hasText: "单词卡（去重）" })
      .locator("strong"),
  ).toHaveText("4");
  await page.getByLabel("搜索已收集词句").fill("student");
  await expect(page.locator(".word-card")).toHaveCount(1);
  await page.getByRole("button", { name: "表达", exact: true }).click();
  await expect(page.locator(".word-card")).toHaveCount(0);
});

test("a previous v2 save is retained and old-window writes cannot replace new path work", async ({
  page,
  context,
}) => {
  const original = {
    ...completeLesson(createInitialProgress(), "hello", 4, 4),
    version: 2,
    name: "旧版的我",
  };
  await page.addInitScript(
    ({ key, data }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, data);
    },
    { key: PREVIOUS_STORAGE_KEY, data: JSON.stringify(original) },
  );
  await page.goto("/?view=feed");
  await expect.poll(() => currentXP(page)).toBe("30");
  await nav(page, "开口计划");
  await page
    .getByRole("button", { name: "学习词句与听读", exact: true })
    .click();
  await finishCourse(page);
  await expect.poll(() => currentXP(page)).toBe("45");
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!),
      PREVIOUS_STORAGE_KEY,
    ),
  ).toEqual(original);
  const older = await context.newPage();
  await older.goto("/");
  await older.evaluate(
    ({ key, old }) => localStorage.setItem(key, JSON.stringify(old)),
    {
      key: PREVIOUS_STORAGE_KEY,
      old: { ...createInitialProgress(), version: 2 },
    },
  );
  await expect.poll(() => currentXP(page)).toBe("45");
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("45");
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).version,
      STORAGE_KEY,
    ),
  ).toBe(12);
});

test("a saved path dialogue resumes offline and remains isolated from another local learner", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await nav(page, "开口计划");
  await page
    .getByRole("button", { name: "练习本单元对话", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", {
      name: unit.scenario.steps[0].options.find((o) => o.correct)!.text,
      exact: true,
    })
    .click();
  await dialog.getByRole("button", { name: "确认回应" }).click();
  await dialog.getByRole("button", { name: "继续对话" }).click();
  await dialog.getByRole("button", { name: "退出练习" }).click();
  await context.setOffline(true);
  await page.reload();
  await nav(page, "开口计划");
  await page
    .getByRole("button", { name: "练习本单元对话", exact: true })
    .click();
  await expect(dialog.locator(".activity-dialog-header")).toContainText(
    "2 / 4",
  );
  await finishScenario(page, 1);
  await expect.poll(() => currentXP(page)).toBe("20");
  await openLearners(page);
  await page.getByLabel("新档案的称呼").fill("新学习者");
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect.poll(() => currentXP(page)).toBe("0");
  await nav(page, "开口计划");
  await expect(
    page.getByRole("progressbar", { name: "开口计划完成单元" }),
  ).toHaveAttribute("aria-valuenow", "0");
  await expect(
    page.getByText(`0 / ${learningUnits.length * 2} 项练习已检查`),
  ).toBeVisible();
});

test("local recording can be replayed and downloaded without awarding learning progress", async ({}, testInfo) => {
  const browser = await chromium.launch({
    channel: "chrome",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const context = await browser.newContext({
      permissions: ["microphone"],
      viewport:
        testInfo.project.name === "mobile"
          ? { width: 390, height: 844 }
          : { width: 1440, height: 1080 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    await page.goto(process.env.PLAYWRIGHT_BASE_URL || "http://localhost:4173");
    await nav(page, "开口计划");
    await page.getByRole("button", { name: "开始录音", exact: true }).click();
    await expect(
      page.getByText("正在录音，只采集麦克风声音", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".recorder-timer")).toContainText("已录 1", {
      timeout: 6000,
    });
    await page.getByRole("button", { name: "停止录音", exact: true }).click();
    const playback = page.getByLabel("回听这次录音");
    await expect(playback).toBeVisible();
    await playback.evaluate(async (audio: HTMLAudioElement) => {
      await audio.play();
    });
    await expect
      .poll(() =>
        playback.evaluate((audio: HTMLAudioElement) => audio.currentTime),
      )
      .toBeGreaterThan(0);
    await playback.evaluate((audio: HTMLAudioElement) => audio.pause());
    const download = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "下载这次录音", exact: true })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      /\.webm$|\.m4a$|\.ogg$/,
    );
    await expect.poll(() => currentXP(page)).toBe("0");
    await page
      .getByRole("button", { name: `第2单元：${learningUnits[1].title}` })
      .click();
    await expect(page.getByLabel("回听这次录音")).toHaveCount(0);
  } finally {
    await browser.close();
  }
});
