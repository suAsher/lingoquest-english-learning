import { currentXP } from "./helpers/navigation";
import { legacyMode, navigate } from "./helpers/navigation";
import { completeEncounter } from "./helpers/encounter";
import { test, expect, type Page } from "@playwright/test";
import { getGameBoard, getGameSummary } from "../../src/games/rounds";
import type { GameMode, GameSession } from "../../src/games/types";
import { createInitialProgress } from "../../src/learning/engine";
import { collectPhrase } from "../../src/learning/experience";
import { getRecommendedGameMode } from "../../src/learning/daily-journey";
import { learningUnits } from "../../src/path";
import { STORAGE_KEY, PREVIOUS_STORAGE_KEY } from "../../src/learning/storage";
import { waitForOfflineReady } from "./helpers/offline";

const titles = { match: "词句寻宝", build: "句子拼桥", listen: "听音快递" };
async function saved(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    STORAGE_KEY,
  );
}
async function session(page: Page, mode: GameMode): Promise<GameSession> {
  await expect
    .poll(async () => (await saved(page))?.games.sessions[mode])
    .toBeTruthy();
  return (await saved(page)).games.sessions[mode];
}
async function hub(page: Page) {
  await legacyMode(page, "游戏城");
}
async function play(page: Page, mode: GameMode) {
  await hub(page);
  await page
    .getByRole("button", { name: `开始${titles[mode]}`, exact: true })
    .click();
}
async function solve(page: Page, mode: GameMode) {
  const run = await session(page, mode);
  const board = getGameBoard(mode, run);
  const dialog = page.getByRole("dialog");
  for (const q of board.questions) {
    if ((await session(page, mode)).results[q.id].answer) continue;
    if (mode === "match") {
      await dialog
        .getByRole("button", { name: `英文：${q.english}`, exact: true })
        .click();
      await dialog
        .getByRole("button", { name: `含义：${q.meaning}`, exact: true })
        .click();
    } else if (mode === "build") {
      for (const token of q.sentence.split(/\s+/))
        await dialog
          .locator(".arcade-token-bank button:not(:disabled)")
          .getByText(token, { exact: true })
          .first()
          .click();
      await dialog
        .getByRole("button", { name: "检查这座桥", exact: true })
        .click();
    } else {
      await dialog
        .getByRole("button", { name: "改用文字提示", exact: true })
        .click();
      await expect(
        dialog.getByText("文字辅助模式 · 这题用了提示", { exact: true }),
      ).toBeVisible();
      await dialog
        .getByRole("button", { name: `投递到：${q.meaning}`, exact: true })
        .click();
    }
    await expect
      .poll(async () => (await session(page, mode)).results[q.id].answer)
      .toBeTruthy();
  }
  await expect(
    dialog.getByRole("region", { name: "小游戏结算" }),
  ).toBeVisible();
}
async function close(page: Page) {
  await page.getByRole("button", { name: "退出小游戏", exact: true }).click();
}

test("three distinct games save a frozen unfinished round and daily rewards cannot be farmed", async ({
  page,
}, info) => {
  await page.goto("/?view=feed");
  await play(page, "match");
  const original = await session(page, "match");
  const first = getGameBoard("match", original).questions[0];
  await page
    .getByRole("button", { name: `英文：${first.english}`, exact: true })
    .click();
  await page
    .getByRole("button", { name: `含义：${first.meaning}`, exact: true })
    .click();
  await expect
    .poll(async () => (await session(page, "match")).results[first.id].answer)
    .toBeTruthy();
  await close(page);
  await page.reload();
  await hub(page);
  await page.getByRole("button", { name: "继续词句寻宝", exact: true }).click();
  expect((await session(page, "match")).seed).toBe(original.seed);
  expect((await session(page, "match")).wordIds).toEqual(original.wordIds);
  await solve(page, "match");
  await expect.poll(() => currentXP(page)).toBe("5");
  const completedSeed = (await session(page, "match")).seed;
  await page.getByRole("button", { name: "再开一关", exact: true }).click();
  await expect
    .poll(async () => (await session(page, "match")).seed)
    .not.toBe(completedSeed);
  await solve(page, "match");
  await expect.poll(() => currentXP(page)).toBe("5");
  await close(page);
  for (const mode of ["build", "listen"] as const) {
    await play(page, mode);
    await solve(page, mode);
    if (mode === "listen") {
      const summary = getGameSummary(mode, await session(page, mode));
      expect(summary.hinted).toBe(3);
      expect(summary.firstTry).toBe(0);
      await page.screenshot({
        path: `test-results/${info.project.name}-arcade-outcome.png`,
        animations: "disabled",
      });
    }
    await close(page);
  }
  const progress = await saved(page);
  expect(progress.xp).toBe(15);
  expect(progress.reviews).toEqual({});
  expect(progress.experience.completedActivities).toEqual([]);
  expect(Object.values(progress.games.log)[0]).toEqual([
    "match",
    "build",
    "listen",
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("v5 migrates without overwrite and only explicit self-recall reschedules due words", async ({
  page,
}) => {
  let current = createInitialProgress();
  for (const word of learningUnits[0].words)
    current = collectPhrase(current, word.id);
  const { games, ...legacy } = current;
  const raw = JSON.stringify({ ...legacy, version: 5 });
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    { key: PREVIOUS_STORAGE_KEY, value: raw },
  );
  await page.goto("/?view=feed");
  await play(page, "match");
  await solve(page, "match");
  const before = await saved(page);
  expect(before.version).toBe(12);
  expect(
    Object.values(before.reviews).every((card: any) => card.interval === 0),
  ).toBe(true);
  const target = getGameBoard("match", await session(page, "match"))
    .questions[0];
  await page
    .getByRole("button", { name: `能独立想起：${target.english}`, exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).reviews[target.id].interval)
    .toBe(1);
  expect((await saved(page)).xp).toBe(10);
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      PREVIOUS_STORAGE_KEY,
    ),
  ).toBe(raw);
});

test("the daily route connects a real practice step, a life response, a lesson and a speaking self-check", async ({
  page,
}, info) => {
  await page.goto("/?view=feed");
  await navigate(page, "今日路线");
  const daily = page.getByRole("region", { name: "今日学习路线" });
  await expect(daily.locator(".daily-task")).toHaveCount(4);
  const mode = getRecommendedGameMode(await saved(page));
  await play(page, mode);
  await solve(page, mode);
  await close(page);
  await navigate(page, "今日路线");
  await daily
    .locator('[data-task-id="encounter"]')
    .getByRole("button", { name: /开始：/ })
    .click();
  await completeEncounter(page);
  await page.getByRole("button", { name: "退出营地对话", exact: true }).click();
  await daily.getByRole("button", { name: "学习一小节", exact: true }).click();
  await expect
    .poll(async () => (await saved(page)).games.dailyPlan.learningDone)
    .toBe(false);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "继续学一点", exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).games.dailyPlan.learningDone)
    .toBe(true);
  await page.getByRole("button", { name: "退出练习", exact: true }).click();
  await daily
    .getByRole("button", { name: "我已说过并自查", exact: true })
    .click();
  await expect(daily.locator(".daily-finish[role=status]")).toContainText(
    "今天这一小步已完成。",
  );
  expect((await saved(page)).xp).toBe(5);
  await daily.getByRole("button", { name: "3 分钟", exact: true }).click();
  await expect(daily.locator(".daily-task")).toHaveCount(1);
  await page.reload();
  await navigate(page, "今日路线");
  await expect(
    page.getByRole("button", { name: "3 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({
    path: `test-results/${info.project.name}-daily-journey.png`,
    animations: "disabled",
  });
});

test("games and frozen progress remain usable offline after the complete app cache", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "One full-library offline check covers the shared static runtime",
  );
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await play(page, "build");
  await solve(page, "build");
  await close(page);
  await page.reload();
  expect((await saved(page)).xp).toBe(5);
  await navigate(page, "今日路线");
  await expect(
    page.getByRole("region", { name: "今日学习路线" }),
  ).toBeVisible();
});
