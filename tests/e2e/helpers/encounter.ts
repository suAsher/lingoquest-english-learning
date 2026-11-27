import { expect, type Page } from "@playwright/test";
import { adventureEncounters } from "../../../src/adventure/content";
import { saved } from "./defense";

/** Exercise authored responses through the real UI, never write completion state. */
export async function completeEncounter(
  page: Page,
  options: {
    intentIndex?: number;
    collect?: boolean;
    speak?: boolean;
    hint?: boolean;
  } = {},
) {
  const dialog = page.getByRole("dialog", {
    name: "营地生活对话",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const choices = dialog.getByRole("button", { name: /选择补给意图：/ });
  if (await choices.count()) {
    await choices.nth(options.intentIndex ?? 0).click();
    await expect(dialog.getByLabel("用英语回应")).toBeVisible();
  }
  const progress = await saved(page),
    id = progress.adventure.activeAttemptId!;
  const attempt = progress.adventure.attempts[id];
  const encounter = adventureEncounters.find(
    (item) => item.id === attempt.encounterId,
  )!;
  const intent = encounter.intents.find(
    (item) => item.id === attempt.intentId,
  )!;
  for (let index = attempt.step; index < intent.steps.length; index++) {
    if (options.hint && index === attempt.step) {
      await dialog
        .getByRole("button", { name: "查看参考回应", exact: true })
        .click();
      await expect(
        dialog.getByRole("region", { name: "参考回应" }),
      ).toBeVisible();
    }
    await dialog.getByLabel("用英语回应").fill(intent.steps[index].example);
    await dialog
      .getByRole("button", { name: "回应这句话", exact: true })
      .click();
    await expect
      .poll(async () => (await saved(page)).adventure.attempts[id].step)
      .toBe(index + 1);
  }
  await expect(
    dialog.getByRole("region", { name: "生活对话完成记录" }),
  ).toBeVisible();
  if (options.collect) {
    await dialog
      .getByRole("button", { name: "把这两句加入复习", exact: true })
      .click();
    await expect(
      dialog.getByRole("button", { name: "这两句已加入复习", exact: true }),
    ).toBeDisabled();
  }
  if (options.speak) {
    await dialog
      .getByRole("button", { name: "我已换成自己的信息说过", exact: true })
      .click();
    await expect
      .poll(async () => (await saved(page)).adventure.attempts[id].spokenOn)
      .toBeTruthy();
  }
  return { id, encounter, intent };
}
