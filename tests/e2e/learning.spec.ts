import { currentXP } from "./helpers/navigation";
import { navigate, morePractice } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, type Page } from "@playwright/test";
import { lessons } from "../../src/learning/curriculum";
import { createInitialProgress } from "../../src/learning/engine";

async function nav(page: Page, name: string) {
  await navigate(page, name);
}
async function finishLesson(
  page: Page,
  incorrectFirst = false,
  lesson = lessons[0],
  expectResult = true,
) {
  const dialog = page.getByRole("dialog");
  for (const [index, exercise] of lesson.exercises.entries()) {
    if (exercise.type === "build") {
      for (const token of exercise.options)
        await dialog
          .locator(".word-bank")
          .getByRole("button", { name: token, exact: true })
          .click();
    } else {
      const answer =
        incorrectFirst && index === 0 ? exercise.options[0] : exercise.answer;
      await dialog
        .locator(".answer-options")
        .getByRole("button", { name: answer, exact: false })
        .click();
    }
    await dialog.getByRole("button", { name: "检查答案" }).click();
    if (incorrectFirst && index === 0)
      await expect(
        dialog.getByText("没关系，这正是学习发生的时刻。"),
      ).toBeVisible();
    await dialog
      .getByRole("button", {
        name: index === lesson.exercises.length - 1 ? "完成冒险" : "继续",
        exact: true,
      })
      .click();
  }
  if (expectResult)
    await expect(
      dialog.getByRole("heading", { name: "这一步，走得很棒！" }),
    ).toBeVisible();
}

test("a real lesson unlocks progress, persists, and feeds spaced review", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?view=feed");
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  await finishLesson(page, true);
  await expect(
    page.getByRole("dialog").getByText("+30", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /收好回忆/ }).click();
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("30");
  await nav(page, "冒险地图");
  await page
    .locator("summary")
    .filter({ hasText: "起步热身 · 原六站练习" })
    .click();
  await expect(
    page.locator(".map-stop").nth(1).getByRole("button"),
  ).toBeEnabled();
  await expect(
    page.locator(".map-stop").nth(2).getByRole("button"),
  ).toBeDisabled();
  await page.locator(".map-stop").first().getByRole("button").click();
  await finishLesson(page);
  await expect(
    page.getByRole("dialog").getByText("+0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /收好回忆/ }).click();
  await nav(page, "记忆背包");
  await expect(page.locator(".word-card")).toHaveCount(4);
  await page.getByRole("button", { name: /开始今日复习/ }).click();
  for (let index = 0; index < 4; index++) {
    await page.getByRole("button", { name: /揭晓意思/ }).click();
    await page
      .getByRole("button", { name: index === 0 ? /还不熟/ : /我记得/ })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: "又一次相遇，记得更牢了。" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /收好背包/ }).click();
  await expect.poll(() => currentXP(page)).toBe("50");
  await expect(page.getByRole("button", { name: /开始今日复习/ })).toHaveCount(
    0,
  );
  expect(errors).toEqual([]);
});

test("all pages fit small screens and settings persist", async ({
  page,
}, testInfo) => {
  await page.goto("/?view=feed");
  for (const title of [
    "今日探索",
    "冒险地图",
    "记忆背包",
    "口语角",
    "我的成长",
  ]) {
    await nav(page, title);
    const dimensions = await page.evaluate(() => ({
      full: document.documentElement.scrollWidth,
      viewport: window.innerWidth,
    }));
    expect(dimensions.full, title).toBeLessThanOrEqual(dimensions.viewport);
  }
  await page.getByRole("button", { name: /60 XP/ }).click();
  await page.getByLabel("我希望被称呼为").fill("小树");
  await page.getByRole("button", { name: "保存称呼" }).click();
  await expect(page.getByRole("status")).toContainText("称呼已更新");
  await page.reload();
  await nav(page, "我的成长");
  await expect(page.getByRole("button", { name: /60 XP/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("heading", { name: "小树", exact: true }),
  ).toBeVisible();
  await nav(page, "今日探索");
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-home.png`,
    fullPage: true,
    animations: "disabled",
  });
});

test("an external backup rollback gives visible feedback for a now-locked lesson", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?view=feed");
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  await finishLesson(page);
  await page.getByRole("button", { name: /收好回忆/ }).click();
  await nav(page, "冒险地图");
  await page
    .locator("summary")
    .filter({ hasText: "起步热身 · 原六站练习" })
    .click();
  await page.locator(".map-stop").nth(1).getByRole("button").click();
  const second = await context.newPage();
  await second.goto("/?view=feed");
  await nav(second, "我的成长");
  await second.getByLabel("选择学习备份文件").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(createInitialProgress())),
  });
  await second.getByRole("button", { name: "替换当前档案" }).click();
  await expect.poll(() => currentXP(page)).toBe("0");
  await finishLesson(page, false, lessons[1], false);
  await expect(page.getByRole("status")).toContainText("请先完成前面的课程");
  expect(errors).toEqual([]);
});

test("production app opens and starts a lesson while offline", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "发现一句想用的英语" }),
  ).toBeVisible();
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  await finishLesson(page);
  await expect(
    page.getByRole("dialog").getByText("+30", { exact: true }),
  ).toBeVisible();
});

test("unfinished lessons do not award and keyboard can close dialogs", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: "检查答案" }),
  ).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "退出练习" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => currentXP(page)).toBe("0");
});

test("installation guide is reachable on every screen size", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await page.getByRole("button", { name: "安装应用", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByText("iPhone / iPad", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog").getByText("Windows / Mac", { exact: true }),
  ).toBeVisible();
});

test("a second app window cannot erase completed learning", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  const second = await context.newPage();
  await second.goto("/?view=feed");
  await nav(second, "我的成长");
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  await finishLesson(page);
  await second.getByRole("button", { name: /60 XP/ }).click();
  await second.reload();
  await expect.poll(() => currentXP(second)).toBe("30");
});

test("listening exercise offers a reading fallback before answering", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await morePractice(page);
  await page.getByRole("button", { name: /开始今日冒险/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .locator(".answer-options")
    .getByRole("button", { name: "Hello!", exact: false })
    .click();
  await dialog.getByRole("button", { name: "检查答案" }).click();
  await dialog.getByRole("button", { name: "继续", exact: true }).click();
  await dialog.getByRole("button", { name: "无法播放？查看原句" }).click();
  await expect(
    dialog.getByText("Nice to meet you.", { exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "检查答案" })).toBeDisabled();
});
