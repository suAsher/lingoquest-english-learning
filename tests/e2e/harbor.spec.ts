import { legacyHome } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, type Page } from "@playwright/test";
import { STORAGE_KEY } from "../../src/learning/storage";
import type { HarborRun } from "../../src/harbor/types";

async function run(page: Page): Promise<HarborRun> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).harbor.run,
    STORAGE_KEY,
  );
}
async function phase(page: Page, value: string) {
  await expect.poll(async () => (await run(page)).phase).toBe(value);
}
async function openChapter(page: Page) {
  await legacyHome(page);
  await page.getByRole("button", { name: /开始海港灯塔|继续冒险/ }).click();
  await expect(
    page.getByRole("dialog", { name: "海港灯塔", exact: true }),
  ).toBeVisible();
}

test("harbor connects corrected delivery, a real tactical battle, saved resume and a changed next request", async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.clock.install();
  await page.goto("/");
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 60000));
  await expect(
    page.getByRole("navigation", { name: "主导航" }).getByRole("button"),
  ).toHaveCount(4);
  await expect(page.locator("video")).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-harbor-home.png`,
    animations: "disabled",
  });
  await openChapter(page);
  await phase(page, "briefing");
  const first = await run(page);
  expect(first.quantity).toBe(2);
  expect(first.gate).toBe("left");
  await page.getByRole("button", { name: "领取维修任务", exact: true }).click();
  await phase(page, "order");
  for (const word of ["I'd like", "two", "repair kits,", "please."])
    await page.getByRole("button", { name: word, exact: true }).click();
  await page.getByRole("button", { name: "回应伙伴", exact: true }).click();
  await phase(page, "delivery");
  await page.getByRole("button", { name: /Right gate/ }).click();
  await expect.poll(async () => (await run(page)).mistakes).toBe(1);
  expect((await run(page)).hp).toBe(70);
  await page.getByRole("button", { name: /Left gate/ }).click();
  await phase(page, "equipment");
  expect((await run(page)).hp).toBe(100);
  await expect(page.getByRole("button", { name: /^装备/ })).toHaveCount(3);
  await page.getByRole("button", { name: "装备分裂箭", exact: true }).click();
  await phase(page, "battle");
  for (let i = 0; i < 6; i++) {
    const before = (await run(page)).tick;
    await page.clock.runFor(500);
    await expect
      .poll(async () => (await run(page)).tick)
      .toBeGreaterThan(before);
  }
  await page.screenshot({
    path: `test-results/${info.project.name}-harbor-battle.png`,
    animations: "disabled",
  });
  await page.getByRole("button", { name: "暂停守卫灯塔", exact: true }).click();
  const pausedTick = (await run(page)).tick;
  await page.clock.runFor(3000);
  expect((await run(page)).tick).toBe(pausedTick);
  await page
    .getByRole("button", { name: "保存并退出海港灯塔", exact: true })
    .click();
  await page.reload();
  await openChapter(page);
  expect((await run(page)).tick).toBe(pausedTick);
  const resume = page.getByRole("button", {
    name: "继续守卫灯塔",
    exact: true,
  });
  if (await resume.count()) await resume.first().click();
  for (let i = 0; i < 500 && (await run(page)).phase === "battle"; i++) {
    let r = await run(page);
    if (r.wave === 3 && r.board[0] !== "mage") {
      await page
        .getByRole("button", {
          name: new RegExp(`第${r.board.indexOf("mage") + 1}路法师`),
        })
        .click();
      await page
        .getByRole("button", {
          name: new RegExp(
            `第1路${r.board[0] === "ranger" ? "游侠" : "寒冰守卫"}`,
          ),
        })
        .click();
      await expect.poll(async () => (await run(page)).board[0]).toBe("mage");
    }
    r = await run(page);
    if (r.enemies.length && r.energy >= 2 && r.tick - r.castAt >= 4) {
      await page
        .getByRole("button", {
          name: `瞄准第${r.enemies[0].lane + 1}路`,
          exact: true,
        })
        .click();
      await page.getByRole("button", { name: /^施放/ }).click();
      await expect
        .poll(async () => (await run(page)).energy)
        .toBe(r.energy - 2);
    }
    const before = (await run(page)).tick;
    await page.clock.runFor(500);
    await expect
      .poll(async () => (await run(page)).tick)
      .toBeGreaterThan(before);
  }
  await phase(page, "debrief");
  expect((await run(page)).outcome).toBe("victory");
  await page.screenshot({
    path: `test-results/${info.project.name}-harbor-result.png`,
    animations: "disabled",
  });
  await page
    .getByRole("textbox", { name: "战后英语回应", exact: true })
    .fill("Two repair kits for the left gate.");
  await page.getByRole("button", { name: "回应伙伴", exact: true }).click();
  await expect
    .poll(async () => (await run(page)).answer)
    .toBe("Two repair kits for the left gate.");
  await page.getByRole("button", { name: "收好这段旅程", exact: true }).click();
  await phase(page, "complete");
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    STORAGE_KEY,
  );
  expect(saved.harbor.history).toHaveLength(1);
  expect(saved.harbor.history[0].spoken).toBe(false);
  expect(saved.xp).toBe(0);
  await page
    .getByRole("button", { name: "再走一段新旅程", exact: true })
    .click();
  await phase(page, "briefing");
  expect((await run(page)).quantity).toBe(3);
  expect((await run(page)).gate).toBe("right");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("cached harbor restores the exact scene offline without creating a new journey", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "One full cache validates the shared offline runtime",
  );
  await page.goto("/");
  await waitForOfflineReady(page);
  await openChapter(page);
  await page.getByRole("button", { name: "领取维修任务", exact: true }).click();
  await phase(page, "order");
  const id = (await run(page)).id;
  await page
    .getByRole("button", { name: "保存并退出海港灯塔", exact: true })
    .click();
  await context.setOffline(true);
  await page.reload();
  await openChapter(page);
  expect((await run(page)).id).toBe(id);
  expect((await run(page)).phase).toBe("order");
  await page
    .getByRole("textbox", { name: "采购英语回应", exact: true })
    .fill("I'd like two repair kits, please.");
  await page.getByRole("button", { name: "回应伙伴", exact: true }).click();
  await phase(page, "delivery");
  await page.reload();
  await openChapter(page);
  expect((await run(page)).id).toBe(id);
  expect((await run(page)).phase).toBe("delivery");
  expect((await run(page)).order).toBe("I'd like two repair kits, please.");
});
