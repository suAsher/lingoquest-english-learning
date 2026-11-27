import { expect, type Page } from "@playwright/test";
import { getProfileStorageKey } from "../../../src/learning/storage";
import { PROFILE_SESSION_KEY } from "../../../src/learning/profiles";
import {
  getConversationScenario,
  getConversationTurn,
} from "../../../src/conversation/content";
import type { ScenarioId } from "../../../src/conversation/content-types";
import type { ConversationState } from "../../../src/conversation/types";
import { navigate, conversationCatalog } from "./navigation";
export const conversationDialog = (page: Page) =>
  page.getByRole("dialog", { name: "连续生活对话", exact: true });
export async function conversationState(
  page: Page,
): Promise<ConversationState> {
  const id = await page.evaluate(
    (key) => sessionStorage.getItem(key) ?? "default",
    PROFILE_SESSION_KEY,
  );
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).conversation,
    getProfileStorageKey(id),
  );
}
export async function currentTurn(page: Page) {
  const s = (await conversationState(page)).active!;
  return getConversationTurn(s.scenarioId, s.variant, s.nodeId, s.slots)!;
}
export async function startConversation(page: Page, scenario: ScenarioId) {
  await navigate(page, "今天");
  await conversationCatalog(page);
  await page
    .getByRole("button", {
      name: `开始对话：${getConversationScenario(scenario)!.title}`,
      exact: true,
    })
    .click();
  await expect(conversationDialog(page)).toBeVisible();
  await expect
    .poll(async () => (await conversationState(page)).active?.scenarioId)
    .toBe(scenario);
}
export async function typeConversationAnswer(page: Page, choiceIndex = 0) {
  const dialog = conversationDialog(page),
    turn = await currentTurn(page);
  if ((await conversationState(page)).active!.modality !== "write")
    await dialog.getByRole("button", { name: "安静打字", exact: true }).click();
  await dialog
    .getByRole("textbox", { name: "我的英语回应", exact: true })
    .fill(
      turn.choices[Math.min(choiceIndex, turn.choices.length - 1)].accepted[0],
    );
  await dialog.getByRole("button", { name: "提交回应", exact: true }).click();
  await expect
    .poll(async () => (await conversationState(page)).active!.feedback?.status)
    .toBe("accepted");
}
export async function nextConversation(page: Page) {
  const before = (await conversationState(page)).active!;
  await conversationDialog(page)
    .getByRole("button", { name: "接着聊", exact: true })
    .click();
  await expect
    .poll(async () => {
      const n = (await conversationState(page)).active!;
      return n.complete || n.nodeId !== before.nodeId;
    })
    .toBe(true);
}
export async function finishConversation(page: Page, choiceIndex = 0) {
  for (let i = 0; i < 6; i++) {
    const s = (await conversationState(page)).active!;
    if (s.complete) break;
    if (!s.feedback) await typeConversationAnswer(page, choiceIndex);
    await nextConversation(page);
  }
  const completed = (await conversationState(page)).active!;
  expect(completed.complete).toBe(true);
  expect(completed.turns.length).toBeGreaterThanOrEqual(3);
  expect(completed.turns.length).toBeLessThanOrEqual(5);
  await conversationDialog(page)
    .getByRole("button", { name: "完成，回到今天", exact: true })
    .click();
  return completed;
}
