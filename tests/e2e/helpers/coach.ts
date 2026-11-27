import { expect, type Page } from "@playwright/test";
import { getProfileStorageKey } from "../../../src/learning/storage";
import { PROFILE_SESSION_KEY } from "../../../src/learning/profiles";
import type { Progress } from "../../../src/learning/types";
import { getCoachTask } from "../../../src/coach/content";
export const expressionDialog = (page: Page) =>
  page.getByRole("dialog", { name: "表达复习", exact: true });
export async function learnerProgress(page: Page): Promise<Progress> {
  const id = await page.evaluate(
    (key) => sessionStorage.getItem(key) ?? "default",
    PROFILE_SESSION_KEY,
  );
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    getProfileStorageKey(id),
  );
}
export async function startDailyExpression(page: Page) {
  await page
    .getByRole("button", { name: "开始今天的表达", exact: true })
    .click();
  await expect(expressionDialog(page)).toBeVisible();
}
export async function finishExpression(page: Page, spoken = false) {
  const dialog = expressionDialog(page),
    session = (await learnerProgress(page)).coach!.active!;
  if (spoken) {
    await dialog.getByRole("button", { name: "开口练习", exact: true }).click();
    await dialog
      .getByRole("button", { name: "我说完了，核对意思", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "我表达清楚了", exact: true })
      .click();
  } else {
    await dialog.getByRole("button", { name: "安静打字", exact: true }).click();
    await dialog
      .getByRole("textbox", { name: "我的英语回应" })
      .fill(getCoachTask(session.taskId)!.accepted[0]);
    await dialog.getByRole("button", { name: "提交回应", exact: true }).click();
  }
  await expect(dialog.getByRole("region", { name: "表达反馈" })).toBeVisible();
  await dialog
    .getByRole("button", { name: "完成这次练习", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "这次表达已经留下。" }),
  ).toBeVisible();
  const completed = (await learnerProgress(page)).coach!.active!;
  expect(completed.complete).toBe(true);
  await dialog
    .getByRole("button", { name: "完成，回到今天", exact: true })
    .click();
  return completed;
}
