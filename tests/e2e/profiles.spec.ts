import { currentXP, historicalSettings } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, type Page } from "@playwright/test";
import {
  createInitialProgress,
  completeLesson,
} from "../../src/learning/engine";
import { STORAGE_KEY } from "../../src/learning/storage";
import { clips } from "../../src/experience/content";

async function manage(page: Page) {
  await page.locator("header .avatar").click();
}
async function addLearner(page: Page, name: string) {
  await manage(page);
  await page.getByLabel("新档案的称呼").fill(name);
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
  await expect(page.locator("header .avatar")).toHaveAttribute(
    "title",
    `当前档案：${name}`,
  );
}
async function choose(page: Page, name: string) {
  await manage(page);
  await page
    .getByRole("button", { name: `切换到${name}`, exact: true })
    .click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
}
async function learnClip(page: Page) {
  const quiz = page.locator(".quick-challenge");
  await quiz
    .getByRole("button", { name: clips[0].challenge.answer, exact: true })
    .click();
  await quiz.getByRole("button", { name: "检查我的理解" }).click();
  await expect.poll(() => currentXP(page)).toBe("10");
}
async function growth(page: Page) {
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: /我的/ })
    .click();
  await historicalSettings(page);
}

test("separate learners retain original progress and resume their own saved work", async ({
  page,
}, testInfo) => {
  const original = {
    ...completeLesson(createInitialProgress(), "hello", 4, 4),
    name: "小树",
  };
  await page.addInitScript(
    ({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, data);
    },
    { key: STORAGE_KEY, data: JSON.stringify(original) },
  );
  await page.goto("/?view=feed");
  await expect.poll(() => currentXP(page)).toBe("30");
  await addLearner(page, "小海");
  await expect.poll(() => currentXP(page)).toBe("0");
  await learnClip(page);
  await choose(page, "小树");
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("30");
  await choose(page, "小海");
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("10");
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!),
      STORAGE_KEY,
    ),
  ).toEqual(original);
  await manage(page);
  await expect(page.getByRole("dialog")).toContainText("不是带密码的账户");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-profiles.png`,
    animations: "disabled",
  });
});

test("two tabs can study as different learners and keep their selection after refresh", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  const second = await context.newPage();
  await second.goto("/?view=feed");
  await addLearner(second, "远行");
  await learnClip(second);
  await expect.poll(() => currentXP(page)).toBe("0");
  await growth(page);
  await page.getByRole("button", { name: /60 XP/ }).click();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "{}").dailyGoal,
        STORAGE_KEY,
      ),
    )
    .toBe(60);
  await page.reload();
  await expect(page.locator("header .avatar")).toHaveAttribute(
    "title",
    "当前档案：旅行者",
  );
  await growth(page);
  await expect(page.getByRole("button", { name: /60 XP/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await second.reload();
  await expect(second.locator("header .avatar")).toHaveAttribute(
    "title",
    "当前档案：远行",
  );
  await growth(second);
  await expect(second.getByRole("button", { name: /30 XP/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => currentXP(second)).toBe("10");
});

test("a backup is previewed, cancellable and only replaces the selected learner", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await addLearner(page, "现在的我");
  await growth(page);
  const backup = {
    ...completeLesson(createInitialProgress(), "hello", 4, 4),
    name: "以前的我",
  };
  const file = {
    name: "learning.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  };
  const input = page.getByLabel("选择学习备份文件");
  await input.setInputFiles(file);
  await expect(
    page.getByRole("heading", { name: "确认这份学习备份" }),
  ).toBeVisible();
  await expect.poll(() => currentXP(page)).toBe("0");
  await page.getByRole("button", { name: "取消导入" }).click();
  await expect(page.locator(".backup-preview")).toHaveCount(0);
  await input.setInputFiles(file);
  await page.getByRole("button", { name: "替换当前档案" }).click();
  await expect(page.locator(".toast")).toContainText("已导入当前档案");
  await expect.poll(() => currentXP(page)).toBe("30");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出学习备份" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(
    /^LingoQuest-以前的我-\d{4}-\d{2}-\d{2}\.json$/,
  );
  await choose(page, "旅行者");
  await expect.poll(() => currentXP(page)).toBe("0");
});

test("installation reports the actual complete offline cache, including when disconnected", async ({
  page,
  context,
}) => {
  // This case waits for the first full download and then repairs an evicted file.
  if (process.env.PLAYWRIGHT_BASE_URL) test.setTimeout(300000);
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await page.getByRole("button", { name: "安装应用", exact: true }).click();
  await expect(
    page.getByText("应用和课程已可离线打开", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "检查更新与离线状态" }),
  ).toBeVisible();
  await page.evaluate(async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("lingoquest-static-"))
        await (await caches.open(name)).delete("/media/coffee.mp4");
    }
  });
  await page.getByRole("button", { name: "检查更新与离线状态" }).click();
  await expect(
    page.getByText("离线内容尚未准备完整", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "重新下载离线内容" }).click();
  await expect(page.getByText("应用和课程已可离线打开", { exact: true })).toBeVisible(
    { timeout: process.env.PLAYWRIGHT_BASE_URL ? 120000 : 5000 },
  );
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "安装应用", exact: true }).click();
  await expect(
    page.getByText("应用和课程已可离线打开", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "检查更新与离线状态" }).click();
  await expect(page.locator(".offline-update-message")).toBeVisible();
  await expect(
    page.getByText("应用和课程已可离线打开", { exact: true }),
  ).toBeVisible();
});
