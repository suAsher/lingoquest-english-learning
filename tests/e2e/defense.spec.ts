import { openLearners } from "./helpers/navigation";
import { test, expect, type Page } from "@playwright/test";
import {
  createInitialProgress,
  completeLesson,
} from "../../src/learning/engine";
import {
  STORAGE_KEY,
  PREVIOUS_V6_STORAGE_KEY,
} from "../../src/learning/storage";
import type { Progress } from "../../src/learning/types";
import { waitForOfflineReady } from "./helpers/offline";

import {
  saved,
  open,
  start,
  draft,
  summon,
  merge,
  wave,
  growArmy,
  tick,
} from "./helpers/defense";

test("real armies, relic builds and English skills defeat five waves and unlock permanent growth", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.clock.install();
  await page.goto("/?view=feed");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000));
  await open(page);
  await page.screenshot({
    path: `test-results/${info.project.name}-defense-lobby.png`,
    animations: "disabled",
  });
  await start(page);
  await summon(page);
  await summon(page);
  await merge(page, 0, 1);
  await summon(page);
  expect((await saved(page)).defense.run!.board[1]!.rank).toBe(2);
  await wave(page, 1);
  await expect(page.locator(".defense-field.is-running")).toBeVisible();
  await tick(page, 500);
  await expect(page.locator("[data-enemy-id]").first()).toBeVisible();
  await page.locator('[data-command="supply"]').click();
  await expect
    .poll(async () => (await saved(page)).defense.run!.commands.supply)
    .toBe(1);
  if (info.project.name === "mobile") {
    expect(
      await page.locator(".defense-game").evaluate((root) => {
        const targets = root.querySelectorAll(".defense-field, [data-command]");
        return (
          targets.length === 5 &&
          [...targets].every((node) => {
            const box = node.getBoundingClientRect();
            return (
              box.top >= 0 &&
              box.bottom <= innerHeight &&
              box.left >= 0 &&
              box.right <= innerWidth
            );
          })
        );
      }),
    ).toBe(true);
  }
  await page.getByRole("button", { name: "暂停战斗", exact: true }).click();
  const frozen = (await saved(page)).defense.run!;
  await tick(page, 10000);
  expect((await saved(page)).defense.run).toEqual(frozen);
  await page.screenshot({
    path: `test-results/${info.project.name}-defense-battle.png`,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "继续战斗", exact: true }).click();
  let iterations = 0;
  while (iterations++ < 260) {
    let run = (await saved(page)).defense.run!;
    if (run.phase === "victory" || run.phase === "defeat") break;
    if (run.phase === "camp") {
      await page
        .getByRole("button", { name: "跳过这次营地", exact: true })
        .click();
      await expect
        .poll(async () => (await saved(page)).defense.run!.phase)
        .toBe("draft");
      continue;
    }
    if (run.phase === "draft") {
      await draft(page);
      continue;
    }
    await growArmy(page);
    run = (await saved(page)).defense.run!;
    if (run.phase === "prepare") {
      await wave(page, run.wave);
    } else if (run.phase === "battle") {
      const cost = run.relics.includes("battery") ? 2 : 3;
      if (run.energy >= cost && run.tick - run.castAt >= 2) {
        const command =
          run.hp < run.maxHp - 20
            ? "repair"
            : run.enemies.length
              ? "strike"
              : "supply";
        const cast = page.locator(`[data-command="${command}"]`);
        if (await cast.isEnabled()) {
          const count = run.commands[command];
          await cast.click();
          await expect
            .poll(
              async () => (await saved(page)).defense.run!.commands[command],
            )
            .toBe(count + 1);
        }
      }
      await tick(page, 2000);
    }
  }
  const done = await saved(page);
  expect(done.defense.run!.phase).toBe("victory");
  expect(done.defense.run!.wave).toBe(5);
  expect(done.defense.run!.kills).toBeGreaterThan(50);
  expect(done.defense.cleared).toEqual([1]);
  expect(done.defense.shards).toBe(3);
  expect(done.xp).toBe(0);
  expect(done.reviews).toEqual({});
  await expect(
    page.getByRole("heading", { name: "灯塔守住了。" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "本局英文指令复盘" }),
  ).toContainText("使用");
  await page.screenshot({
    path: `test-results/${info.project.name}-defense-victory.png`,
    animations: "disabled",
  });
  await page
    .getByRole("button", { name: "返回星球大厅", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "开始第2关：风铃峡谷", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "升级星火训练 · 2碎晶", exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).defense.upgrades.power)
    .toBe(1);
  expect((await saved(page)).defense.shards).toBe(1);
  await page
    .getByRole("button", { name: "保存并退出星语守城", exact: true })
    .click();
  await page.reload();
  await open(page);
  await expect
    .poll(async () => (await saved(page)).defense.upgrades.power)
    .toBe(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("v6 migration preserves old bytes, a frozen battle resumes paused, and learner armies stay separate", async ({
  page,
}) => {
  await page.clock.install();
  const { defense, adventure, ...old } = completeLesson(
    createInitialProgress(),
    "hello",
    4,
    4,
  );
  const raw = JSON.stringify({ ...old, version: 6 });
  await page.addInitScript(
    ({ key, raw }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
    },
    { key: PREVIOUS_V6_STORAGE_KEY, raw },
  );
  await page.goto("/?view=feed");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000));
  await open(page);
  await start(page);
  await summon(page);
  await wave(page, 1);
  await tick(page, 3000);
  await page.getByLabel("显示中文辅助").click();
  await expect
    .poll(async () => (await saved(page)).defense.chinese)
    .toBe(false);
  const previous = (await saved(page)).defense;
  await page
    .getByRole("button", { name: "保存并退出星语守城", exact: true })
    .click();
  await page.reload();
  await open(page);
  await expect(
    page.getByRole("button", { name: "继续战斗", exact: true }),
  ).toBeVisible();
  await tick(page, 15000);
  expect((await saved(page)).defense).toEqual(previous);
  expect((await saved(page)).version).toBe(12);
  expect((await saved(page)).xp).toBe(30);
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      PREVIOUS_V6_STORAGE_KEY,
    ),
  ).toBe(raw);
  await page
    .getByRole("button", { name: "保存并退出星语守城", exact: true })
    .click();
  await openLearners(page);
  await page.getByLabel("新档案的称呼").fill("星河");
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
  await open(page);
  await expect(
    page.getByRole("button", { name: "继续保存的战斗", exact: true }),
  ).toHaveCount(0);
  expect((await saved(page)).defense).toEqual(previous);
});

test("the full cached strategy game can summon, fight and resume without a connection", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "One complete offline cache check covers the same runtime",
  );
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await page.reload();
  await open(page);
  await start(page);
  await summon(page);
  await summon(page);
  await merge(page, 0, 1);
  await wave(page, 1);
  await expect
    .poll(async () => (await saved(page)).defense.run!.tick)
    .toBeGreaterThan(1);
  await page.getByRole("button", { name: "暂停战斗", exact: true }).click();
  const frozen = (await saved(page)).defense;
  await page.reload();
  await open(page);
  await expect(
    page.getByRole("button", { name: "继续战斗", exact: true }),
  ).toBeVisible();
  expect((await saved(page)).defense).toEqual(frozen);
});
