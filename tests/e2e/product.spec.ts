import { morePractice, navigate } from "./helpers/navigation";
import { test, expect, type Page } from "@playwright/test";
import { adventureEncounters } from "../../src/adventure/content";
import { localDate, createInitialProgress } from "../../src/learning/engine";
import { reduceDefense } from "../../src/defense/engine";
import {
  PREVIOUS_V7_STORAGE_KEY,
  STORAGE_KEY,
} from "../../src/learning/storage";
import {
  saved,
  draft,
  summon,
  merge,
  wave,
  growArmy,
  tick,
} from "./helpers/defense";
import { completeEncounter } from "./helpers/encounter";
import { waitForOfflineReady } from "./helpers/offline";

async function enterHome(page: Page) {
  await morePractice(page);
}

test("the retained product home saves real life responses, recall collection and speaking, then recommends the next task", async ({
  page,
}, info) => {
  await page.goto("/");
  await morePractice(page);
  await expect(
    page.getByRole("button", { name: "开始海港灯塔", exact: true }),
  ).toBeVisible();
  await morePractice(page);
  expect(await page.locator("video").count()).toBe(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-product-home.png`,
    animations: "disabled",
  });
  await morePractice(page);
  await page.getByRole("button", { name: "生活对话练习", exact: true }).click();
  const completed = await completeEncounter(page, {
    collect: true,
    speak: true,
    hint: true,
  });
  let progress = await saved(page);
  expect(progress.adventure.attempts[completed.id].hintedSteps).toContain(0);
  expect(progress.adventure.attempts[completed.id].rewardClaimed).toBe(false);
  expect(
    progress.adventure.daily[
      progress.adventure.attempts[completed.id].completedOn!
    ].missions,
  ).toContain(completed.id);
  for (const step of completed.intent.steps)
    expect(progress.reviews[step.phraseId].interval).toBe(0);
  expect(progress.xp).toBe(0);
  await page.getByRole("button", { name: "退出营地对话", exact: true }).click();
  await morePractice(page);
  await page.getByRole("button", { name: "生活对话练习", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /选择补给意图：/ }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "退出营地对话", exact: true }).click();
  await page.reload();
  await morePractice(page);
  await page.getByText("我的表达与远征记录", { exact: false }).click();
  await page
    .getByRole("button", {
      name: `回看这段对话：${completed.encounter.title}`,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("region", { name: "生活对话完成记录" }),
  ).toContainText(completed.intent.steps[0].example);
  expect((await saved(page)).adventure.sequence).toBe(
    progress.adventure.sequence,
  );
  await page.screenshot({
    path: `test-results/${info.project.name}-product-response.png`,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "退出营地对话", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("a real expedition enters camp, English earns one supply, and the same day route records battle, language, course and speech", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000));
  await morePractice(page);
  await page
    .getByRole("button", { name: "星语守城 · 原有远征", exact: true })
    .click();
  await page
    .getByRole("button", { name: "选择队长：焰星队长", exact: true })
    .click();
  await page
    .getByRole("button", { name: "开始第1关：晨光草原", exact: true })
    .click();
  await expect(page.getByRole("region", { name: "三选一遗物" })).toBeVisible();
  await draft(page);
  await summon(page);
  expect((await saved(page)).adventure.guideSteps).not.toContain("summon");
  await summon(page);
  expect((await saved(page)).adventure.guideSteps).toContain("summon");
  await merge(page, 0, 1);
  await summon(page);
  await wave(page, 1);
  let iterations = 0;
  while (iterations++ < 140) {
    const run = (await saved(page)).defense.run!;
    if (run.phase === "camp" || run.phase === "defeat") break;
    if (run.phase === "draft") {
      await draft(page);
      continue;
    }
    await growArmy(page);
    const latest = (await saved(page)).defense.run!;
    if (latest.phase === "prepare") await wave(page, latest.wave);
    else if (latest.phase === "battle") await tick(page, 2500);
  }
  let progress = await saved(page);
  expect(progress.defense.run!.phase).toBe("camp");
  expect(progress.defense.run!.wave).toBe(3);
  const day = await page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  expect(progress.adventure.daily[day].waves).toHaveLength(2);
  const coins = progress.defense.run!.coins;
  await page
    .getByRole("button", { name: "与营地伙伴交谈", exact: true })
    .click();
  await expect(page.locator(".defense-game")).toHaveAttribute("inert", "");
  const completed = await completeEncounter(page, {
    collect: true,
    speak: true,
  });
  progress = await saved(page);
  expect(progress.adventure.attempts[completed.id].rewardClaimed).toBe(true);
  expect(progress.defense.run!.coins).toBe(coins + 60);
  expect(progress.defense.run!.phase).toBe("draft");
  await page.getByRole("button", { name: "返回远征", exact: true }).click();
  await expect(page.getByRole("region", { name: "三选一遗物" })).toBeVisible();
  expect((await saved(page)).defense.run!.coins).toBe(coins + 60);
  await page.screenshot({
    path: `test-results/${info.project.name}-product-camp.png`,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "保存并退出星语守城", exact: true })
    .click();
  await navigate(page, "今日路线");
  const daily = page.getByRole("region", { name: "今日学习路线" });
  await expect(
    daily.getByRole("progressbar", { name: "今日路线完成任务" }),
  ).toHaveAttribute("aria-valuenow", "3");
  await daily.getByRole("button", { name: "学习一小节", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "继续学一点", exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).games.dailyPlan!.learningDone)
    .toBe(true);
  await page.getByRole("button", { name: "退出练习", exact: true }).click();
  await expect(daily.locator(".daily-finish")).toContainText(
    "今天这一小步已完成。",
  );
  expect((await saved(page)).xp).toBe(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-product-daily.png`,
    animations: "disabled",
  });
});

test("v7 live progress remains separate and a cached product resumes a partial conversation offline", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "One full offline pack verifies the common runtime",
  );
  const initial = createInitialProgress();
  let defense = reduceDefense(initial.defense, { type: "start", stage: 1 });
  defense = reduceDefense(defense, {
    type: "draft",
    runId: defense.run!.id,
    relicId: defense.run!.offered[0],
  });
  defense = reduceDefense(defense, {
    type: "summon",
    runId: defense.run!.id,
    slot: 0,
  });
  const { stars, discoveries, ...oldDefense } = defense;
  const { captain, difficulty, stats, ...oldRun } = defense.run!;
  const { adventure, defense: ignored, ...oldProgress } = initial;
  const raw = JSON.stringify({
    ...oldProgress,
    version: 7,
    defense: { ...oldDefense, run: oldRun },
  });
  await page.addInitScript(
    ({ key, raw }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
    },
    { key: PREVIOUS_V7_STORAGE_KEY, raw },
  );
  await page.goto("/");
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await morePractice(page);
  await page.getByRole("button", { name: "生活对话练习", exact: true }).click();
  const encounter = adventureEncounters[0],
    intent = encounter.intents[0];
  await page
    .getByRole("button", { name: `选择补给意图：${intent.title}`, exact: true })
    .click();
  await page.getByLabel("用英语回应").fill(intent.steps[0].example);
  await page.getByRole("button", { name: "回应这句话", exact: true }).click();
  await expect
    .poll(async () => {
      const p = await saved(page);
      return p.adventure.attempts[p.adventure.activeAttemptId!].step;
    })
    .toBe(1);
  const id = (await saved(page)).adventure.activeAttemptId!;
  await page.reload();
  await morePractice(page);
  await page.getByRole("button", { name: "生活对话练习", exact: true }).click();
  await expect(page.getByLabel("用英语回应")).toBeVisible();
  const completed = await completeEncounter(page, { collect: true });
  expect(completed.id).toBe(id);
  expect((await saved(page)).version).toBe(12);
  expect((await saved(page)).defense.run!.board[0]!.kind).toBe("ranger");
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      PREVIOUS_V7_STORAGE_KEY,
    ),
  ).toBe(raw);
});
