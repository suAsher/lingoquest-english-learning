import { legacyMode } from "./navigation";
import { expect, type Page } from "@playwright/test";
import { STORAGE_KEY } from "../../../src/learning/storage";
import type { Progress } from "../../../src/learning/types";

export async function saved(page: Page): Promise<Progress> {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    STORAGE_KEY,
  );
}
export async function open(page: Page) {
  await legacyMode(page, "游戏城");
  await page.getByRole("button", { name: "进入星语守城", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "星语守城", exact: true }),
  ).toBeVisible();
}
export async function start(page: Page) {
  await page
    .getByRole("button", { name: "开始第1关：晨光草原", exact: true })
    .click();
  await expect(page.getByRole("region", { name: "三选一遗物" })).toBeVisible();
  await draft(page);
}
export async function draft(page: Page) {
  const run = (await saved(page)).defense.run!;
  const priorities = [
    "rapid",
    "echo",
    "wildfire",
    "shatter",
    "piercing",
    "overload",
    "bounty",
    "deep-freeze",
    "bulwark",
    "battery",
    "storm",
    "ember",
  ];
  const id = priorities.find((id) => run.offered.includes(id))!;
  const index = run.offered.indexOf(id);
  await page
    .getByRole("region", { name: "三选一遗物" })
    .getByRole("button")
    .nth(index)
    .click();
  await expect
    .poll(async () => (await saved(page)).defense.run!.phase)
    .toBe("prepare");
}
export async function summon(page: Page) {
  const before = (await saved(page)).defense.run!;
  await page
    .getByRole("button", { name: "召唤英雄 · 60金币", exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).defense.run!.coins)
    .toBe(before.coins - 60);
}
export async function merge(page: Page, from: number, to: number) {
  const rank = (await saved(page)).defense.run!.board[from]!.rank;
  await page.locator(`[data-slot="${from}"]`).click();
  await page.locator(`[data-slot="${to}"]`).click();
  await expect
    .poll(async () => (await saved(page)).defense.run!.board[to]?.rank)
    .toBe(rank + 1);
}
export async function wave(page: Page, number: number) {
  await page
    .getByRole("button", { name: `开始第${number}波`, exact: true })
    .click();
  await expect
    .poll(async () => (await saved(page)).defense.run!.phase)
    .toBe("battle");
  await expect(page.locator(".defense-field.is-running")).toBeVisible();
}
export async function growArmy(page: Page) {
  let run = (await saved(page)).defense.run!;
  if (run.phase !== "battle" && run.phase !== "prepare") return;
  // Choose real formation actions, never write or fast-forward the battle state.
  const pair = run.board.flatMap((hero, from) =>
    hero && hero.rank < 3
      ? run.board.flatMap((other, to) =>
          to > from && other?.kind === hero.kind && other.rank === hero.rank
            ? [[from, to]]
            : [],
        )
      : [],
  )[0];
  if (pair) await merge(page, pair[0], pair[1]);
  run = (await saved(page)).defense.run!;
  if (run.coins >= 60 && run.board.some((hero) => !hero)) await summon(page);
}
export async function tick(page: Page, milliseconds = 1000) {
  const before = (await saved(page))?.defense.run;
  const running = await page.locator(".defense-field.is-running").isVisible();
  await page.clock.runFor(milliseconds);
  if (running && before) {
    await expect
      .poll(async () => (await saved(page)).defense.run!.tick)
      .toBeGreaterThan(before.tick);
  }
}
