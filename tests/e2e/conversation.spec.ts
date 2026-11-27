import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { conversationScenarios } from "../../src/conversation/content";
import { createInitialProgress } from "../../src/learning/engine";
import { STORAGE_KEY } from "../../src/learning/storage";
import {
  navigate,
  historicalSettings,
  conversationCatalog,
} from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { syntheticMicrophone } from "./helpers/microphone";
import {
  conversationDialog,
  conversationState,
  currentTurn,
  startConversation,
  typeConversationAnswer,
  nextConversation,
  finishConversation,
} from "./helpers/conversation";

test("all twelve scenes complete both meaningful branches with carried context through the actual interface", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Exhaustive scene paths on phone viewport",
  );
  test.setTimeout(process.env.PLAYWRIGHT_BASE_URL ? 300000 : 180000);
  await page.goto("/");
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-home.png`,
    animations: "disabled",
  });
  await conversationCatalog(page);
  await page.screenshot({ path: `test-results/${info.project.name}-conversation-catalog.png`, fullPage: true, animations: "disabled" });
  for (const scene of conversationScenarios)
    for (const branch of [0, 1]) {
      await startConversation(page, scene.id);
      await typeConversationAnswer(page, branch);
      await nextConversation(page);
      const active = (await conversationState(page)).active!,
        turn = await currentTurn(page);
      if (scene.id === "cafe") {
        expect(active.slots.drink).toBe(branch === 0 ? "coffee" : "tea");
        expect(active.nodeId).toBe(branch === 0 ? "stock" : "size");
        await expect(
          conversationDialog(page).getByText(turn.partner, { exact: true }),
        ).toBeVisible();
        expect(turn.partner).toContain(branch === 0 ? "out of coffee" : "tea");
      } else if (scene.id === "directions") {
        expect(turn.partner).toContain(active.slots.destination);
        expect(turn.partner).toContain(branch === 0 ? "left" : "right");
      } else if (scene.id === "appointment")
        expect(turn.partner).toContain(active.slots.day);
      await expect(
        conversationDialog(page).getByText(turn.partner, { exact: true }),
      ).toBeVisible();
      await finishConversation(page, branch);
    }
  const saved = await conversationState(page);
  expect(saved.history).toHaveLength(24);
  expect(
    saved.history.every((s) =>
      s.turns.every((t) => t.source === "text" && t.modality === "write"),
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).xp,
      STORAGE_KEY,
    ),
  ).toBe(0);
});

test("a response keeps exact context and draft after reload; unknown wording gives concrete feedback and honest assisted retry", async ({
  page,
}, info) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", {
      value: undefined,
      configurable: true,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto("/");
  await startConversation(page, "cafe");
  await conversationDialog(page)
    .getByText("改用语音转文字（会结束临时录音）", { exact: true })
    .click();
  await expect(
    page.getByText("当前浏览器不支持语音转写，仍可打字或使用本机录音自查。"),
  ).toBeVisible();
  await typeConversationAnswer(page, 0);
  await nextConversation(page);
  const turn = await currentTurn(page);
  await expect(
    conversationDialog(page).getByText(turn.choices[0].accepted[0], {
      exact: true,
    }),
  ).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-branch.png`,
    animations: "disabled",
  });
  await conversationDialog(page)
    .getByRole("textbox", { name: "我的英语回应" })
    .fill("I would love something different.");
  await expect
    .poll(async () => (await conversationState(page)).active!.draft)
    .toBe("I would love something different.");
  const before = (await conversationState(page)).active!;
  await conversationDialog(page)
    .getByRole("button", { name: "保存并退出对话", exact: true })
    .click();
  await page.reload();
  await conversationCatalog(page);
  await page.getByRole("button", { name: "继续这段对话", exact: true }).click();
  expect((await conversationState(page)).active).toEqual(before);
  await expect(page.getByRole("textbox", { name: "我的英语回应" })).toHaveValue(
    before.draft,
  );
  await page.getByRole("button", { name: "提交回应", exact: true }).click();
  await expect
    .poll(async () => (await conversationState(page)).active!.feedback?.status)
    .toBe("unverified");
  const feedback = page.getByRole("region", { name: "本轮反馈" });
  await expect(feedback).toContainText(turn.focus);
  await expect(
    feedback.getByRole("button", { name: "接着聊", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-feedback.png`,
    animations: "disabled",
  });
  await feedback
    .getByRole("button", { name: turn.choices[1].labelZh, exact: true })
    .click();
  await expect
    .poll(async () => (await conversationState(page)).active!.feedback?.source)
    .toBe("self");
  await nextConversation(page);
  expect((await conversationState(page)).active!.turns.at(-1)).toMatchObject({
    source: "self",
    modality: "write",
    hints: 2,
  });
  expect((await conversationState(page)).active!.slots.drink).toBe("water");
  await typeConversationAnswer(page);
  await page.getByRole("button", { name: "再说一次", exact: true }).click();
  await typeConversationAnswer(page);
  await nextConversation(page);
  expect((await conversationState(page)).active!.turns.at(-1)).toMatchObject({
    retries: 1,
    hints: 2,
  });
  await finishConversation(page);
});

test("the first checkpoint is frozen and day seven uses unseen conditions with source-labelled comparison", async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date("2026-11-03T12:00:00") });
  await page.goto("/");
  await navigate(page, "我的");
  const week = page.getByRole("region", { name: "一周对照计划", exact: true });
  await page
    .getByRole("navigation", { name: "练习工具" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-tools.png`,
    animations: "disabled",
  });
  await week.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-week-entry.png`,
    animations: "disabled",
  });
  await week.getByLabel("这周想练的场景").selectOption("cafe");
  await week
    .getByRole("button", { name: "留下第一次尝试", exact: true })
    .click();
  await expect(conversationDialog(page)).toBeVisible();
  const baselineFirst = await currentTurn(page);
  await expect(
    conversationDialog(page).getByText(baselineFirst.choices[0].accepted[0], {
      exact: true,
    }),
  ).toHaveCount(0);
  const baseline = await finishConversation(page);
  expect(baseline.variant).toBe("baseline");
  await navigate(page, "我的");
  await expect(week).toContainText("2026-11-09");
  await expect(
    week.getByRole("button", { name: "开始第7天的新情境", exact: true }),
  ).toHaveCount(0);
  await expect(
    week.getByRole("button", { name: "留下第一次尝试", exact: true }),
  ).toHaveCount(0);
  await startConversation(page, "cafe");
  await finishConversation(page, 1);
  expect((await conversationState(page)).week!.baseline).toEqual(baseline);
  await page.clock.setFixedTime(new Date("2026-11-08T12:00:00"));
  await page.reload();
  await navigate(page, "我的");
  await expect(
    week.getByRole("button", { name: "开始第7天的新情境", exact: true }),
  ).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-11-09T12:00:00"));
  await page.reload();
  await navigate(page, "我的");
  await week
    .getByRole("button", { name: "开始第7天的新情境", exact: true })
    .click();
  await expect(conversationDialog(page)).toBeVisible();
  const newTurn = await currentTurn(page);
  expect(newTurn.partner).not.toBe(baselineFirst.partner);
  await expect(
    conversationDialog(page).getByText(newTurn.choices[0].accepted[0], {
      exact: true,
    }),
  ).toHaveCount(0);
  await finishConversation(page);
  expect((await conversationState(page)).week!.baseline).toEqual(baseline);
  expect((await conversationState(page)).week!.followup!.variant).toBe(
    "followup",
  );
  expect(
    (await conversationState(page)).week!.followup!.turns.every(
      (turn) => turn.modality === "write",
    ),
  ).toBe(true);
  await navigate(page, "我的");
  await expect(
    week.getByRole("region", { name: "第一次尝试", exact: true }),
  ).toContainText("文字");
  await expect(
    week.getByRole("region", { name: "第7天回访", exact: true }),
  ).toContainText(
    `自查 0 轮 · 文字 ${(await conversationState(page)).week!.followup!.turns.length} 轮`,
  );
  await week.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/${info.project.name}-conversation-week.png`,
    fullPage: true,
    animations: "disabled",
  });
  await expect(
    week.getByRole("button", { name: "开始第7天的新情境", exact: true }),
  ).toHaveCount(0);
});

test("offline conversation restores the same branch and plays bundled audio without device speech", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "mobile", "Offline media on phone viewport");
  test.setTimeout(process.env.PLAYWRIGHT_BASE_URL ? 300000 : 90000);
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      value: undefined,
      configurable: true,
    });
    const NativeAudio = window.Audio;
    const audit = { ended: 0, src: "" };
    Object.assign(window, { conversationAudioAudit: audit });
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
  await startConversation(page, "directions");
  await typeConversationAnswer(page, 1);
  await nextConversation(page);
  await page
    .getByRole("textbox", { name: "我的英语回应" })
    .fill("Could you say that again, please?");
  await expect
    .poll(async () => (await conversationState(page)).active!.draft)
    .toBe("Could you say that again, please?");
  const before = (await conversationState(page)).active!;
  await context.setOffline(true);
  await page.reload();
  await conversationCatalog(page);
  await page.getByRole("button", { name: "继续这段对话", exact: true }).click();
  expect((await conversationState(page)).active).toEqual(before);
  await page.getByRole("button", { name: "听对方说", exact: true }).click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (window as unknown as { conversationAudioAudit: { ended: number } })
              .conversationAudioAudit.ended,
        ),
      { timeout: 60000 },
    )
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { conversationAudioAudit: { src: string } })
          .conversationAudioAudit.src,
    ),
  ).toContain("/media/conversation/");
  await page.getByRole("button", { name: "提交回应", exact: true }).click();
  await nextConversation(page);
  expect((await conversationState(page)).active!.nodeId).toBe("repeat");
});

test("v10 migration and separate profiles preserve conversation progress and export a usable v12 backup", async ({
  page,
}) => {
  const fresh = createInitialProgress();
  const old = { ...fresh, version: 10, name: "原档案" } as Record<
    string,
    unknown
  >;
  delete old.conversation;
  const original = JSON.stringify(old);
  await page.addInitScript((value) => {
    if (!localStorage.getItem("lingoquest.progress.v10"))
      localStorage.setItem("lingoquest.progress.v10", value);
  }, original);
  await page.goto("/");
  await startConversation(page, "appointment");
  await finishConversation(page);
  const saved = await conversationState(page);
  expect(
    await page.evaluate(() => localStorage.getItem("lingoquest.progress.v10")),
  ).toBe(original);
  await page.evaluate(() => {
    const old = JSON.parse(localStorage.getItem("lingoquest.progress.v10")!);
    localStorage.setItem(
      "lingoquest.progress.v10",
      JSON.stringify({ ...old, name: "旧窗口的新名字" }),
    );
  });
  await page.reload();
  expect(await conversationState(page)).toEqual(saved);
  await navigate(page, "我的");
  await historicalSettings(page);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出学习备份", exact: true }).click();
  const downloaded = await downloading;
  const backup = await readFile((await downloaded.path())!, "utf8");
  expect(JSON.parse(backup)).toMatchObject({
    version: 12,
    name: "原档案",
    conversation: saved,
  });
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
  await page.getByLabel("新档案的称呼").fill("对话隔离");
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
  expect((await conversationState(page))?.history ?? []).toEqual([]);
  await navigate(page, "我的");
  await historicalSettings(page);
  await page.getByLabel("选择学习备份文件").setInputFiles({
    name: "conversation-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await page.getByRole("button", { name: "替换当前档案", exact: true }).click();
  await expect
    .poll(async () => JSON.stringify(await conversationState(page)))
    .toBe(JSON.stringify(saved));
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "切换到原档案", exact: true })
    .filter({ hasText: "原来的学习记录" })
    .click();
  expect(await conversationState(page)).toEqual(saved);
});

test("baseline recordings survive reload, export separately and report deletion without damaging the checkpoint", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Actual IndexedDB and audio verification on phone viewport",
  );
  await syntheticMicrophone(page);
  await page.goto("/");
  await navigate(page, "我的");
  const week = page.getByRole("region", { name: "一周对照计划", exact: true });
  await week
    .getByRole("button", { name: "留下第一次尝试", exact: true })
    .click();
  await page.getByRole("button", { name: "开始录音", exact: true }).click();
  await page.getByRole("button", { name: "停止录音", exact: true }).click();
  await page
    .getByRole("button", { name: "保存到本机录音库", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "已保存这次录音", exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await conversationState(page)).active!.recordings.length)
    .toBe(1);
  expect((await conversationState(page)).active!.turns).toHaveLength(0);
  const turn = await currentTurn(page);
  await page
    .getByRole("button", { name: "我说完了，核对意思", exact: true })
    .click();
  await conversationDialog(page)
    .getByRole("button", { name: turn.choices[0].labelZh, exact: true })
    .click();
  await nextConversation(page);
  await finishConversation(page);
  const snapshot = (await conversationState(page)).week!.baseline;
  expect(snapshot.turns[0]).toMatchObject({
    modality: "speak",
    source: "self",
    response: "",
  });
  await page.reload();
  await navigate(page, "我的");
  await week.getByRole("button", { name: "回听第 1 段", exact: true }).click();
  await expect
    .poll(() =>
      week
        .getByLabel("一周对照录音")
        .evaluate((el: HTMLAudioElement) => el.duration),
    )
    .toBe(1);
  const library = page.getByRole("region", { name: "本机录音库", exact: true });
  const downloading = page.waitForEvent("download");
  await library.getByRole("button", { name: "下载录音", exact: true }).click();
  expect((await downloading).suggestedFilename()).toMatch(/\.wav$/);
  await library
    .locator(".recording-item-actions")
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await library.screenshot({
    path: `test-results/${info.project.name}-conversation-recording.png`,
    animations: "disabled",
  });
  await library.getByRole("button", { name: "删除录音", exact: true }).click();
  await library
    .getByRole("button", { name: "确认删除录音", exact: true })
    .click();
  await expect(library.locator(".recording-item")).toHaveCount(0);
  await page.reload();
  await navigate(page, "我的");
  await week.getByRole("button", { name: "回听第 1 段", exact: true }).click();
  await expect(week.getByRole("alert")).toContainText("当前设备找不到这段录音");
  expect((await conversationState(page)).week!.baseline).toEqual(snapshot);
});

test("optional transcription requires consent and confirmation and retains its distinct evidence source", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const metrics = { starts: 0 };
    Object.assign(window, { transcriptionTestMetrics: metrics });
    class Recognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult:
        | ((event: { results: { 0: { transcript: string } }[] }) => void)
        | null = null;
      onerror: null = null;
      onend: (() => void) | null = null;
      start() {
        metrics.starts++;
        setTimeout(() => {
          this.onresult?.({
            results: [{ 0: { transcript: "I'd like tea, please." } }],
          });
          this.onend?.();
        }, 20);
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    Object.defineProperty(window, "SpeechRecognition", {
      value: Recognition,
      configurable: true,
    });
  });
  await page.goto("/");
  await startConversation(page, "cafe");
  await page
    .getByText("改用语音转文字（会结束临时录音）", { exact: true })
    .click();
  const aid = page.getByRole("region", { name: "语音转写辅助", exact: true });
  await expect(
    aid.getByRole("button", { name: "开始语音转写", exact: true }),
  ).toBeDisabled();
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { transcriptionTestMetrics: { starts: number } })
          .transcriptionTestMetrics.starts,
    ),
  ).toBe(0);
  await aid
    .getByRole("checkbox", { name: "我同意使用浏览器语音识别服务" })
    .check();
  await aid.getByRole("button", { name: "开始语音转写", exact: true }).click();
  await expect(aid.getByRole("textbox", { name: "核对转写文字" })).toHaveValue(
    "I'd like tea, please.",
  );
  expect((await conversationState(page)).active!.feedback).toBeNull();
  await aid
    .getByRole("button", { name: "确认并填入回应", exact: true })
    .click();
  await page
    .getByRole("button", { name: "核对已确认的转写", exact: true })
    .click();
  await expect
    .poll(async () => (await conversationState(page)).active!.feedback?.source)
    .toBe("transcript");
  await nextConversation(page);
  expect((await conversationState(page)).active!.turns[0]).toMatchObject({
    source: "transcript",
    modality: "speak",
  });
});
