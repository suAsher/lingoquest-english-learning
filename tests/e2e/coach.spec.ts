import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createInitialProgress } from "../../src/learning/engine";
import { STORAGE_KEY } from "../../src/learning/storage";
import {
  createConversationState,
  applyConversationAction,
  getCurrentConversationTurn,
} from "../../src/conversation/engine";
import { getCoachTask } from "../../src/coach/content";
import { navigate, historicalSettings } from "./helpers/navigation";
import {
  finishConversation,
  conversationDialog,
  nextConversation,
} from "./helpers/conversation";
import {
  learnerProgress,
  expressionDialog,
  startDailyExpression,
  finishExpression,
} from "./helpers/coach";
import { waitForOfflineReady } from "./helpers/offline";

test("daily time choices persist and completed work ends the plan before offering optional expansion", async ({
  page,
}, info) => {
  await page.goto("/");
  const home = page.getByRole("region", { name: "我的每日练习" });
  await expect(
    home.getByRole("button", { name: "10 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await home.getByRole("button", { name: "20 分钟", exact: true }).click();
  await expect(home).toContainText("表达 0 / 2 · 对话 0 / 2");
  await page.reload();
  await expect(
    home.getByRole("button", { name: "20 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await home.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect(home).toContainText("表达 0 / 1 · 对话 0 / 0");
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-home.png`,
    animations: "disabled",
  });
  await startDailyExpression(page);
  const task = getCoachTask(
    (await learnerProgress(page)).coach!.active!.taskId,
  )!;
  await expect(
    expressionDialog(page).getByText(task.accepted[0], { exact: true }),
  ).toHaveCount(0);
  await finishExpression(page);
  await expect(
    home.getByRole("heading", { name: "今天的安排完成了。" }),
  ).toBeVisible();
  await expect(
    home.getByRole("button", { name: "开始今天的表达", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(home).toContainText("表达 1 / 1 · 对话 0 / 0");
  await home.getByRole("button", { name: "10 分钟", exact: true }).click();
  await home
    .getByRole("button", { name: "开始今天的对话", exact: true })
    .click();
  await expect(conversationDialog(page)).toBeVisible();
  const spokenSession = (await learnerProgress(page)).conversation!.active!;
  const firstChoice = getCurrentConversationTurn(spokenSession)!.choices[0];
  await conversationDialog(page)
    .getByRole("button", { name: "我说完了，核对意思", exact: true })
    .click();
  await conversationDialog(page)
    .getByRole("button", { name: firstChoice.labelZh, exact: true })
    .click();
  await nextConversation(page);
  const spokenEvidence = (await learnerProgress(page)).coach!.evidence.find(
    (x) => x.id === `c:${spokenSession.id}:${spokenSession.nodeId}`,
  );
  expect(spokenEvidence).toMatchObject({
    source: "self",
    modality: "speak",
    response: "",
  });
  await conversationDialog(page)
    .getByRole("button", { name: "保存并退出对话", exact: true })
    .click();
  await page.reload();
  expect(
    (await learnerProgress(page)).coach!.evidence.find(
      (x) => x.id === spokenEvidence!.id,
    ),
  ).toEqual(spokenEvidence);
  await home
    .getByRole("button", { name: "继续上次的对话", exact: true })
    .click();
  await expect(conversationDialog(page)).toBeVisible();
  await finishConversation(page);
  await expect(home).toContainText("表达 1 / 1 · 对话 1 / 1");
  await expect(
    home.getByRole("heading", { name: "今天的安排完成了。" }),
  ).toBeVisible();
  const saved = await learnerProgress(page);
  expect(saved.coach!.history).toHaveLength(1);
  expect(saved.coach!.evidence.some((x) => x.id.startsWith("c:"))).toBe(true);
  expect(saved.xp).toBe(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-day-complete.png`,
    animations: "disabled",
  });
});

test("an expression returns in a different context on the next day with spoken and written evidence kept separate", async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date("2026-11-06T12:00:00") });
  await page.goto("/");
  await page.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await startDailyExpression(page);
  const first = await finishExpression(page);
  expect(first.feedback).toMatchObject({
    source: "text",
    modality: "write",
    hints: 0,
  });
  await page.clock.setFixedTime(new Date("2026-11-07T12:00:00"));
  await page.reload();
  await expect(
    page.getByRole("region", { name: "我的每日练习" }),
  ).toContainText("复习时间");
  await startDailyExpression(page);
  const second = (await learnerProgress(page)).coach!.active!;
  expect(second.expressionId).toBe(first.expressionId);
  expect(getCoachTask(second.taskId)!.context).not.toBe(
    getCoachTask(first.taskId)!.context,
  );
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-transfer.png`,
    animations: "disabled",
  });
  const completed = await finishExpression(page, true);
  expect(completed.feedback).toMatchObject({
    source: "self",
    modality: "speak",
    hints: 0,
  });
  await navigate(page, "复习");
  const library = page.getByRole("region", { name: "我的表达库" });
  const card = library.getByRole("article").filter({
    has: page.getByRole("heading", { name: "礼貌提出请求", exact: true }),
  });
  await expect(card).toContainText("自查 1 次 · 文字 1 次");
  await expect(card).toContainText("2 种情境");
  await expect(card).toContainText("其中 1 次选择开口");
  await expect(card).toContainText("2026-11-10");
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-library.png`,
    animations: "disabled",
  });
  await card.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-evidence.png`,
    animations: "disabled",
  });
  const records = (await learnerProgress(page)).coach!.evidence;
  await page.reload();
  expect((await learnerProgress(page)).coach!.evidence).toEqual(records);
});

test("storage failure retains the exact draft and unknown wording remains unverified until explicit assisted self-check", async ({
  page,
}, info) => {
  await page.addInitScript((key) => {
    const original = Storage.prototype.setItem;
    Object.assign(window, { coachFailSave: false });
    Storage.prototype.setItem = function (k, v) {
      if (
        k === key &&
        (window as unknown as { coachFailSave: boolean }).coachFailSave
      )
        throw new DOMException("Storage quota exceeded", "QuotaExceededError");
      return original.call(this, k, v);
    };
  }, STORAGE_KEY);
  await page.goto("/");
  await startDailyExpression(page);
  const dialog = expressionDialog(page);
  await dialog.getByRole("button", { name: "安静打字", exact: true }).click();
  const input = dialog.getByRole("textbox", { name: "我的英语回应" });
  await expect(input).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { coachFailSave: boolean }).coachFailSave = true;
  });
  await input.fill("Any chance of some water for me?");
  await expect(
    dialog.getByRole("button", { name: "重试保存这一步", exact: true }),
  ).toBeVisible();
  await expect(input).toHaveValue("Any chance of some water for me?");
  await expect(dialog).not.toHaveAttribute("inert", "");
  await page.evaluate(() => {
    (window as unknown as { coachFailSave: boolean }).coachFailSave = false;
  });
  await dialog
    .getByRole("button", { name: "重试保存这一步", exact: true })
    .click();
  await expect
    .poll(async () => (await learnerProgress(page)).coach!.active!.draft)
    .toBe("Any chance of some water for me?");
  await dialog
    .getByRole("button", { name: "保存并退出表达练习", exact: true })
    .click();
  await page.reload();
  await page
    .getByRole("button", { name: "继续上次的表达", exact: true })
    .click();
  await expect(input).toHaveValue("Any chance of some water for me?");
  await dialog.getByRole("button", { name: "提交回应", exact: true }).click();
  await expect
    .poll(
      async () => (await learnerProgress(page)).coach!.active!.feedback?.status,
    )
    .toBe("unverified");
  await expect(
    dialog.getByRole("button", { name: "完成这次练习", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-coach-feedback.png`,
    animations: "disabled",
  });
  await dialog
    .getByRole("button", { name: "对照后，我表达清楚了", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "完成这次练习", exact: true })
    .click();
  await expect(
    dialog.getByRole("heading", { name: "这次表达已经留下。", exact: true }),
  ).toBeVisible();
  expect((await learnerProgress(page)).coach!.evidence.at(-1)).toMatchObject({
    source: "self",
    modality: "write",
    hints: 2,
  });
});

test("v11 migration deduplicates existing responses and coach progress remains isolated and exportable across profiles", async ({
  page,
}) => {
  let conversation = createConversationState();
  conversation = applyConversationAction(
    conversation,
    { type: "start", scenarioId: "cafe", kind: "baseline" },
    "2026-11-05",
  );
  for (let i = 0; i < 5 && !conversation.active!.complete; i++) {
    const active = conversation.active!,
      at = { sessionId: active.id, nodeId: active.nodeId };
    conversation = applyConversationAction(
      conversation,
      { ...at, type: "modality", value: "write" },
      "2026-11-05",
    );
    conversation = applyConversationAction(
      conversation,
      {
        ...at,
        type: "submit",
        value: getCurrentConversationTurn(active)!.choices[0].accepted[0],
      },
      "2026-11-05",
    );
    conversation = applyConversationAction(
      conversation,
      { ...at, type: "next" },
      "2026-11-05",
    );
  }
  const legacy = {
    ...createInitialProgress(),
    version: 11,
    name: "旧学习者",
    conversation,
  } as Record<string, unknown>;
  delete legacy.coach;
  const original = JSON.stringify(legacy);
  await page.addInitScript((value) => {
    if (!localStorage.getItem("lingoquest.progress.v11"))
      localStorage.setItem("lingoquest.progress.v11", value);
  }, original);
  await page.goto("/");
  await page.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const migrated = await learnerProgress(page);
  expect(migrated.version).toBe(12);
  expect(migrated.coach!.evidence).toHaveLength(
    conversation.active!.turns.length,
  );
  expect(new Set(migrated.coach!.evidence.map((x) => x.id)).size).toBe(
    migrated.coach!.evidence.length,
  );
  expect(
    await page.evaluate(() => localStorage.getItem("lingoquest.progress.v11")),
  ).toBe(original);
  await startDailyExpression(page);
  await finishExpression(page);
  const recorded = (await learnerProgress(page)).coach!;
  await navigate(page, "我的");
  await historicalSettings(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出学习备份", exact: true }).click();
  const backup = await readFile((await (await download).path())!, "utf8");
  expect(JSON.parse(backup).coach).toEqual(recorded);
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
  await page.getByLabel("新档案的称呼").fill("新的学习者");
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
  await navigate(page, "今天");
  await page.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect((await learnerProgress(page)).coach!.evidence).toEqual([]);
  await navigate(page, "我的");
  await historicalSettings(page);
  await page.getByLabel("选择学习备份文件").setInputFiles({
    name: "coach-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await page.getByRole("button", { name: "替换当前档案", exact: true }).click();
  await expect
    .poll(async () => (await learnerProgress(page)).coach)
    .toEqual(recorded);
});

test("offline expression resumes its exact draft and plays its bundled example with device speech disabled", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Offline packaged narration on phone viewport",
  );
  test.setTimeout(process.env.PLAYWRIGHT_BASE_URL ? 300000 : 90000);
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: undefined,
      configurable: true,
    });
    const NativeAudio = window.Audio,
      audit = { ended: 0, src: "" };
    Object.assign(window, { coachAudioAudit: audit });
    window.Audio = class extends NativeAudio {
      constructor(src?: string) {
        super(src);
        this.addEventListener("ended", () => {
          audit.ended++;
          audit.src = this.currentSrc;
        });
      }
    };
  });
  await page.goto("/");
  await waitForOfflineReady(page);
  await page.getByRole("button", { name: "2 分钟", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "2 分钟", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await startDailyExpression(page);
  const dialog = expressionDialog(page);
  await dialog.getByRole("button", { name: "安静打字", exact: true }).click();
  await dialog
    .getByRole("textbox", { name: "我的英语回应" })
    .fill("Could I have");
  await expect
    .poll(async () => (await learnerProgress(page)).coach!.active!.draft)
    .toBe("Could I have");
  const before = (await learnerProgress(page)).coach!.active!;
  await context.setOffline(true);
  await page.reload();
  await page
    .getByRole("button", { name: "继续上次的表达", exact: true })
    .click();
  await expect(dialog).toBeVisible();
  expect((await learnerProgress(page)).coach!.active).toEqual(before);
  await dialog
    .getByRole("button", { name: "给我一点提示", exact: true })
    .click();
  await dialog
    .getByRole("button", { name: "看看表达示例", exact: true })
    .click();
  await dialog.getByRole("button", { name: "听表达示例", exact: true }).click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { coachAudioAudit: { ended: number } })
              .coachAudioAudit.ended,
        ),
      { timeout: 60000 },
    )
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { coachAudioAudit: { src: string } })
          .coachAudioAudit.src,
    ),
  ).toContain("/media/conversation/");
  await finishExpression(page);
  await expect(
    page.getByRole("region", { name: "我的每日练习" }),
  ).toContainText("今天的安排完成了。");
  expect((await learnerProgress(page)).coach!.evidence.at(-1)).toMatchObject({
    hints: 2,
    source: "text",
  });
});
