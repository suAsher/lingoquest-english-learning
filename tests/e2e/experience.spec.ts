import { currentXP } from "./helpers/navigation";
import { navigate, legacyMode } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, type Page } from "@playwright/test";
import { clips, scenarios, microCourses } from "../../src/experience/content";
import {
  completeLesson,
  createInitialProgress,
} from "../../src/learning/engine";
import { LEGACY_STORAGE_KEY, STORAGE_KEY } from "../../src/learning/storage";

test("phone users can read the first video caption without scrolling", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Phone viewport acceptance");
  await page.goto("/?view=feed");
  const caption = await page.locator(".caption-en").first().boundingBox();
  const navigation = await page.locator(".sidebar").boundingBox();
  expect(caption!.y + caption!.height).toBeLessThan(navigation!.y);
});

async function nav(page: Page, name: string) {
  await navigate(page, name);
}
async function clipChallenge(page: Page, clip = clips[0]) {
  const quiz = page.locator(".quick-challenge");
  await quiz
    .getByRole("button", { name: clip.challenge.answer, exact: true })
    .click();
  await quiz.getByRole("button", { name: "检查我的理解" }).click();
  await expect(quiz.getByText("这一句已练习，现在去生活里用。")).toBeVisible();
}
async function answerScenario(page: Page, scenario = scenarios[0], start = 0) {
  const dialog = page.getByRole("dialog");
  for (let index = start; index < scenario.steps.length; index++) {
    const step = scenario.steps[index];
    if (step.acceptedAnswers?.length)
      await dialog.getByLabel("用英语回应").fill(step.acceptedAnswers[0]);
    else
      await dialog
        .getByRole("button", {
          name: step.options.find((option) => option.correct)!.text,
          exact: true,
        })
        .click();
    await dialog.getByRole("button", { name: "确认回应" }).click();
    if (index < scenario.steps.length - 1)
      await dialog.getByRole("button", { name: "继续对话" }).click();
  }
  await expect(
    dialog.getByRole("heading", { name: "这段对话，你做到了。" }),
  ).toBeVisible();
}

test("shorts connect real video, saved expression, practice and targeted speaking", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?view=feed");
  await expect(
    page.getByRole("heading", { name: "发现一句想用的英语" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("video")
        .first()
        .evaluate((video) => video.readyState),
    )
    .toBeGreaterThanOrEqual(2);
  expect(
    await page
      .locator("video")
      .first()
      .evaluate((video) => video.duration),
  ).toBeCloseTo(18, 0);
  await expect.poll(() => currentXP(page)).toBe("0");
  await page.getByRole("button", { name: "收藏这句表达", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "表达已加入背包" }),
  ).toBeVisible();
  await expect.poll(() => currentXP(page)).toBe("0");
  await clipChallenge(page);
  await expect.poll(() => currentXP(page)).toBe("10");
  await page.getByRole("button", { name: "跟读这句", exact: true }).click();
  await expect(page.locator(".speaking-phrase h2")).toHaveText(
    clips[0].challenge.answer,
  );
  await nav(page, "记忆背包");
  await expect(page.locator(".word-card")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("a scenario can pause, resume, accept a typed reply and only reward once", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await legacyMode(page, "剧情闯关");
  await page
    .getByRole("button", {
      name: `进入情景：${scenarios[0].title}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  const first = scenarios[0].steps[0].options.find((option) => option.correct)!;
  await dialog.getByRole("button", { name: first.text, exact: true }).click();
  await dialog.getByRole("button", { name: "确认回应" }).click();
  await dialog.getByRole("button", { name: "继续对话" }).click();
  await dialog.getByRole("button", { name: "退出练习" }).click();
  await page.reload();
  await legacyMode(page, "剧情闯关");
  await page
    .getByRole("button", {
      name: `进入情景：${scenarios[0].title}`,
      exact: true,
    })
    .click();
  await expect(dialog.locator(".activity-dialog-header")).toContainText(
    "2 / 4",
  );
  await answerScenario(page, scenarios[0], 1);
  await expect(dialog.getByText("+20 XP", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "再练一次" }).click();
  await answerScenario(page);
  await expect(dialog.getByText("+0 XP", { exact: true })).toBeVisible();
  await expect.poll(() => currentXP(page)).toBe("20");
});

test("microcourse explanations and active recall form a resumable lesson", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await legacyMode(page, "轻课堂");
  await page
    .getByRole("button", {
      name: `开始微课：${microCourses[0].title}`,
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "继续学一点" }).click();
  await dialog.getByRole("button", { name: "退出练习" }).click();
  await page.reload();
  await legacyMode(page, "轻课堂");
  await page
    .getByRole("button", {
      name: `开始微课：${microCourses[0].title}`,
      exact: true,
    })
    .click();
  await expect(dialog.locator(".activity-dialog-header")).toContainText(
    "讲解 2 / 3",
  );
  await dialog.getByRole("button", { name: "继续学一点" }).click();
  await dialog.getByRole("button", { name: "开始小练习" }).click();
  for (const [index, exercise] of microCourses[0].checks.entries()) {
    if (exercise.type === "build")
      for (const token of exercise.options)
        await dialog
          .locator(".activity-word-bank")
          .getByRole("button", { name: token, exact: true })
          .click();
    else
      await dialog
        .locator(".activity-choice-list")
        .getByRole("button", { name: exercise.answer, exact: false })
        .click();
    await dialog.getByRole("button", { name: "检查答案" }).click();
    if (index < microCourses[0].checks.length - 1)
      await dialog.getByRole("button", { name: "继续练习" }).click();
  }
  await expect(
    dialog.getByRole("heading", { name: "这个表达，现在会用了。" }),
  ).toBeVisible();
  await expect.poll(() => currentXP(page)).toBe("15");
});

test("v1 progress migrates without erasing the original save", async ({
  page,
  context,
}) => {
  const v2 = completeLesson(createInitialProgress(), "hello", 4, 4);
  const { experience, ...old } = v2;
  const legacy = {
    ...old,
    version: 1,
    history: Object.fromEntries(
      Object.entries(old.history).map(([day, { activities, ...stats }]) => [
        day,
        stats,
      ]),
    ),
  };
  await context.addInitScript(
    ({ key, json }) => localStorage.setItem(key, json),
    { key: LEGACY_STORAGE_KEY, json: JSON.stringify(legacy) },
  );
  await page.goto("/?view=feed");
  await expect.poll(() => currentXP(page)).toBe("30");
  await clipChallenge(page);
  await expect.poll(() => currentXP(page)).toBe("40");
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("40");
  const saves = await page.evaluate(
    ({ oldKey, newKey }) => ({
      old: JSON.parse(localStorage.getItem(oldKey)!),
      next: JSON.parse(localStorage.getItem(newKey)!),
    }),
    { oldKey: LEGACY_STORAGE_KEY, newKey: STORAGE_KEY },
  );
  expect(saves.old).toEqual(legacy);
  expect(saves.next.version).toBe(12);
  expect(saves.next.completedLessons).toEqual(["hello"]);
});

test("clip navigation saves position and media can play and seek offline", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await page.getByRole("button", { name: "下一条短片" }).click();
  await expect(page.locator(".short-companion>h2")).toHaveText(clips[1].title);
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) ?? "{}").experience?.lastClipId,
        STORAGE_KEY,
      ),
    )
    .toBe("plans");
  await page.reload();
  await expect(page.locator(".short-companion>h2")).toHaveText(clips[1].title);
  await context.setOffline(true);
  await page.reload();
  const video = page.locator("video").first();
  await expect
    .poll(() => video.evaluate((node) => node.readyState))
    .toBeGreaterThanOrEqual(2);
  await video.evaluate(async (node) => {
    node.currentTime = 8;
    await node.play();
  });
  await expect
    .poll(() => video.evaluate((node) => node.currentTime))
    .toBeGreaterThan(8);
  const range = await page.evaluate(async () => {
    const response = await fetch("/media/plans.mp4", {
      headers: { Range: "bytes=0-99" },
    });
    return {
      status: response.status,
      bytes: (await response.arrayBuffer()).byteLength,
      range: response.headers.get("Content-Range"),
    };
  });
  expect(range.status).toBe(206);
  expect(range.bytes).toBe(100);
  expect(range.range).toMatch(/^bytes 0-99\//);
  await expect(page.locator(".clip-expression")).toHaveCount(1);
});

test("switching modes or hiding the app stops video playback", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  const video = page.locator("video").first();
  await video.evaluate(async (node) => {
    await node.play();
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => video.evaluate((node) => node.paused)).toBe(true);
  await legacyMode(page, "剧情闯关");
  await expect(page.locator("video")).toHaveCount(0);
});
