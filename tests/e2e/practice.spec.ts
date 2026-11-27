import { syntheticMicrophone } from "./helpers/microphone";
import { test, expect, type Page } from "@playwright/test";
import { practiceUnits, getPracticeUnit } from "../../src/practice/content";
import type { PracticeState } from "../../src/practice/types";
import { getProfileStorageKey } from "../../src/learning/storage";
import { PROFILE_SESSION_KEY } from "../../src/learning/profiles";
import { navigate, basicPractice, basicReview } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";

async function state(page: Page): Promise<PracticeState> {
  const profileId = await page.evaluate(
    (key) => sessionStorage.getItem(key) ?? "default",
    PROFILE_SESSION_KEY,
  );
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).practice,
    getProfileStorageKey(profileId),
  );
}
async function openToday(page: Page) {
  await navigate(page, "今天");
  await basicPractice(page);
  await page.getByRole("button", { name: /^(开始|继续)今天的练习$/ }).click();
  await expect(
    page.getByRole("dialog", { name: "生活口语练习" }),
  ).toBeVisible();
}
async function answerCurrent(page: Page) {
  const s = (await state(page)).active!;
  const step = s.steps[s.index];
  const dialog = page.getByRole("dialog", { name: "生活口语练习" });
  if (step.kind === "listen") {
    await dialog
      .getByRole("button", { name: "展开对照字幕", exact: true })
      .click();
    await dialog
      .getByRole("radio", {
        name: getPracticeUnit(s.unitId)!.listen.answer,
        exact: true,
      })
      .check();
    await dialog.getByRole("button", { name: "提交理解", exact: true }).click();
  } else {
    if (s.modality !== "write")
      await dialog
        .getByRole("button", { name: "安静打字", exact: true })
        .click();
    await dialog
      .getByRole("textbox", { name: "我的英语回应" })
      .fill(step.turn!.accepted[0]);
    await dialog.getByRole("button", { name: "提交回应", exact: true }).click();
  }
  await expect
    .poll(async () => Boolean((await state(page)).active!.feedback))
    .toBe(true);
}
async function next(page: Page) {
  const s = (await state(page)).active!;
  await page.getByRole("button", { name: "继续练习", exact: true }).click();
  await expect
    .poll(async () => {
      const n = (await state(page)).active!;
      return n.complete || n.index !== s.index;
    })
    .toBe(true);
}
async function finish(page: Page) {
  for (let i = 0; i < 15; i++) {
    const s = (await state(page)).active!;
    if (s.complete) break;
    if (!s.feedback) await answerCurrent(page);
    await next(page);
  }
  expect((await state(page)).active!.complete).toBe(true);
  await page
    .getByRole("button", { name: "完成，回到今天", exact: true })
    .click();
}

test("daily practice hides challenge answers, preserves drafts and records hints and quiet responses honestly", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(
    page.getByRole("navigation", { name: "主导航" }).getByRole("button"),
  ).toHaveCount(4);
  await expect(
    page.getByRole("button", { name: "开始海港灯塔", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({
    path: `test-results/${info.project.name}-practice-home.png`,
    animations: "disabled",
  });
  await openToday(page);
  // Complete comprehension and two scaffolded turns through the visible interface.
  for (let i = 0; i < 3; i++) {
    await answerCurrent(page);
    await next(page);
  }
  const active = (await state(page)).active!;
  const turn = active.steps[active.index].turn!;
  expect(active.steps[active.index].kind).toBe("challenge");
  await expect(page.getByText(turn.accepted[0], { exact: true })).toHaveCount(
    0,
  );
  await page.screenshot({
    path: `test-results/${info.project.name}-practice-challenge.png`,
    animations: "disabled",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "给我一点提示", exact: true }).click();
  await page.getByRole("button", { name: "看看表达示例", exact: true }).click();
  await expect(page.getByText(turn.accepted[0], { exact: true })).toBeVisible();
  await page
    .getByRole("textbox", { name: "我的英语回应" })
    .fill(turn.accepted[0]);
  await expect
    .poll(async () => (await state(page)).active!.draft)
    .toBe(turn.accepted[0]);
  await page
    .getByRole("button", { name: "保存并退出练习", exact: true })
    .click();
  await page.reload();
  await openToday(page);
  await expect(page.getByRole("textbox", { name: "我的英语回应" })).toHaveValue(
    turn.accepted[0],
  );
  expect((await state(page)).active!.hintLevel).toBe(2);
  await finish(page);
  const saved = await state(page);
  expect(saved.completed.introductions).toBeTruthy();
  expect(saved.attempts.filter((a) => a.modality === "speak")).toHaveLength(0);
  const assisted = saved.attempts.find((a) => a.stepId === turn.id)!;
  expect(assisted).toMatchObject({
    hints: 2,
    modality: "write",
    source: "answer",
    success: true,
    retained: false,
  });
  expect(
    saved.attempts.find((a) => a.kind === "challenge" && a.stepId !== turn.id),
  ).toMatchObject({
    hints: 0,
    modality: "write",
    success: true,
    retained: false,
  });
  expect(Object.keys(saved.reviews).some((k) => k.startsWith("write:"))).toBe(
    true,
  );
});

test("every authored unit can be completed through its real comprehension and response tasks", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Complete content acceptance on the phone viewport",
  );
  test.setTimeout(180000);
  await page.goto("/");
  for (const unit of practiceUnits) {
    await basicPractice(page);
    const details = page.getByText("全部 12 个训练单元", { exact: true });
    if (
      (await page
        .getByRole("button", { name: `练习：${unit.title}`, exact: true })
        .count()) === 0
    )
      await details.click();
    await page
      .getByRole("button", { name: `练习：${unit.title}`, exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "生活口语练习", exact: true }),
    ).toBeVisible();
    await expect
      .poll(async () => (await state(page)).active?.unitId)
      .toBe(unit.id);
    await finish(page);
    expect((await state(page)).completed[unit.id]).toBeTruthy();
  }
  const saved = await state(page);
  expect(Object.keys(saved.completed)).toHaveLength(12);
  expect(new Set(saved.attempts.map((a) => a.unitId)).size).toBe(12);
  expect(saved.attempts.every((a) => a.modality !== "speak")).toBe(true);
});

test("an unknown written answer stays unverified until explicit assisted self-check", async ({
  page,
}) => {
  await page.goto("/");
  await basicPractice(page);
  await page.getByRole("button", { name: "先练 2 分钟", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "生活口语练习" });
  await dialog.getByRole("button", { name: "安静打字", exact: true }).click();
  await dialog
    .getByRole("textbox", { name: "我的英语回应" })
    .fill("Would you mind repeating what you just said?");
  await dialog.getByRole("button", { name: "提交回应", exact: true }).click();
  await expect
    .poll(async () => (await state(page)).active!.feedback?.source)
    .toBe("unverified");
  expect((await state(page)).attempts.at(-1)).toMatchObject({
    success: null,
    source: "unverified",
  });
  await dialog
    .getByRole("button", { name: "对照后，意思表达完整", exact: true })
    .click();
  await expect
    .poll(async () => (await state(page)).active!.feedback?.needsAssessment)
    .toBe(false);
  expect((await state(page)).attempts.at(-1)).toMatchObject({
    hints: 2,
    source: "self",
    success: true,
    retained: false,
    modality: "write",
  });
  await next(page);
  await expect(
    page.getByRole("button", { name: "完成，回到今天", exact: true }),
  ).toBeVisible();
});

test("a new day reviews an unseen context for the same expression rather than claiming same-day retention", async ({
  page,
}, info) => {
  await page.clock.install({ time: new Date("2026-11-03T12:00:00") });
  await page.goto("/");
  await openToday(page);
  await finish(page);
  expect((await state(page)).attempts.some((a) => a.retained)).toBe(false);
  await page.clock.setFixedTime(new Date("2026-11-04T12:00:00"));
  await page.reload();
  await navigate(page, "复习");
  await basicReview(page);
  await page.screenshot({
    path: `test-results/${info.project.name}-practice-review.png`,
    animations: "disabled",
    fullPage: true,
  });
  // Choose a production review rather than the separate listening review.
  await page
    .getByRole("article")
    .filter({ has: page.getByText("我叫林。", { exact: true }) })
    .getByRole("button", {
      name: "复习：让新朋友认识你 · 文字表达",
      exact: true,
    })
    .click();
  await expect
    .poll(async () => (await state(page)).active?.mode)
    .toBe("review");
  await expect(
    page.getByRole("dialog", { name: "生活口语练习" }),
  ).toBeVisible();
  const s = (await state(page)).active!;
  expect(s.steps[0].kind).toBe("transfer");
  expect(getPracticeUnit(s.unitId)!.transfer.map((t) => t.id)).toContain(
    s.steps[0].id,
  );
  await answerCurrent(page);
  expect((await state(page)).attempts.at(-1)).toMatchObject({
    kind: "transfer",
    modality: "write",
    hints: 0,
    retained: true,
    source: "answer",
  });
  await next(page);
  await page.screenshot({
    path: `test-results/${info.project.name}-practice-retention.png`,
    animations: "disabled",
  });
});

test("a phone can resume the exact practice step and draft offline", async ({
  page,
  context,
}, info) => {
  test.skip(info.project.name !== "mobile", "Offline phone acceptance");
  await page.goto("/");
  await waitForOfflineReady(page);
  await openToday(page);
  await answerCurrent(page);
  await next(page);
  await page.getByRole("button", { name: "安静打字", exact: true }).click();
  await page
    .getByRole("textbox", { name: "我的英语回应" })
    .fill("My name is Lin.");
  await expect
    .poll(async () => (await state(page)).active!.draft)
    .toBe("My name is Lin.");
  const before = (await state(page)).active!;
  await context.setOffline(true);
  await page.reload();
  await openToday(page);
  expect((await state(page)).active).toEqual(before);
  await expect(page.getByRole("textbox", { name: "我的英语回应" })).toHaveValue(
    "My name is Lin.",
  );
  await page.getByRole("button", { name: "提交回应", exact: true }).click();
  await expect
    .poll(async () => (await state(page)).active!.feedback?.success)
    .toBe(true);
});

test("the complete packaged dialogue plays offline before a pure listening attempt is recorded", async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Real offline audio decoding on the phone viewport",
  );
  test.setTimeout(process.env.PLAYWRIGHT_BASE_URL ? 300000 : 90000);
  // Disallow device speech fallback so only the packaged media can satisfy this test.
  await page.addInitScript(() =>
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: undefined,
    }),
  );
  await page.goto("/");
  await waitForOfflineReady(page);
  await context.setOffline(true);
  await openToday(page);
  const dialog = page.getByRole("dialog", { name: "生活口语练习" });
  await dialog
    .getByRole("radio", {
      name: getPracticeUnit("introductions")!.listen.answer,
      exact: true,
    })
    .check();
  const submit = dialog.getByRole("button", { name: "提交理解", exact: true });
  await expect(submit).toBeDisabled();
  await dialog
    .getByRole("button", { name: "播放完整对话", exact: true })
    .click();
  await expect(submit).toBeEnabled({ timeout: 60000 });
  await submit.click();
  await expect.poll(async () => (await state(page)).attempts.length).toBe(1);
  expect((await state(page)).attempts[0]).toMatchObject({
    modality: "listen",
    hints: 0,
    success: true,
    source: "answer",
    retained: false,
  });
});

test("saved speech audio survives reload, stays in its learner profile and exports and deletes explicitly", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "mobile",
    "Profile-scoped audio acceptance in a real browser",
  );
  await syntheticMicrophone(page);
  await page.goto("/");
  await basicPractice(page);
  await page.getByRole("button", { name: "先练 2 分钟", exact: true }).click();
  await page.getByRole("button", { name: "开口练习", exact: true }).click();
  await page.getByRole("button", { name: "开始录音", exact: true }).click();
  await page.getByRole("button", { name: "停止录音", exact: true }).click();
  await page
    .getByRole("button", { name: "保存到本机录音库", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "已保存这次录音", exact: true }),
  ).toBeVisible();
  expect((await state(page)).attempts).toHaveLength(0);
  await page.getByRole("button", { name: "我说清楚了", exact: true }).click();
  await expect.poll(async () => (await state(page)).attempts.length).toBe(1);
  expect((await state(page)).attempts[0]).toMatchObject({
    modality: "speak",
    source: "self",
    success: true,
    retained: false,
  });
  await next(page);
  await page
    .getByRole("button", { name: "完成，回到今天", exact: true })
    .click();
  const learning = await state(page);
  await navigate(page, "我的");
  const library = page.getByRole("region", { name: "本机录音库", exact: true });
  await expect(library.locator(".recording-item")).toHaveCount(1);
  await page.reload();
  await navigate(page, "我的");
  await expect(library.locator(".recording-item")).toHaveCount(1);
  await library.getByRole("button", { name: "回听录音", exact: true }).click();
  await expect
    .poll(() =>
      library
        .locator("audio")
        .evaluate((node: HTMLAudioElement) => node.duration),
    )
    .toBe(1);
  const download = page.waitForEvent("download");
  await library.getByRole("button", { name: "下载录音", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.wav$/);
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
  await page.getByLabel("新档案的称呼").fill("录音隔离测试");
  await page.getByRole("button", { name: /创建并开始/ }).click();
  await expect(page.getByRole("dialog", { name: "本机学习档案" })).toHaveCount(
    0,
  );
  await navigate(page, "我的");
  await expect(library).toContainText("还没有保存录音");
  expect((await state(page)).attempts).toEqual([]);
  await expect(library.locator(".recording-item")).toHaveCount(0);
  await page
    .getByRole("button", { name: "切换学习档案", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "切换到旅行者", exact: true }).click();
  await navigate(page, "我的");
  await expect(library.locator(".recording-item")).toHaveCount(1);
  expect(await state(page)).toEqual(learning);
  await library
    .locator(".recording-item-actions")
    .evaluate((node) => node.scrollIntoView({ block: "center" }));
  await library.screenshot({
    path: `test-results/${info.project.name}-practice-recordings.png`,
    animations: "disabled",
  });
  await library.getByRole("button", { name: "删除录音", exact: true }).click();
  await library.getByRole("button", { name: "取消删除", exact: true }).click();
  await expect(library.locator(".recording-item")).toHaveCount(1);
  await library.getByRole("button", { name: "删除录音", exact: true }).click();
  await library
    .getByRole("button", { name: "确认删除录音", exact: true })
    .click();
  await expect(library.locator(".recording-item")).toHaveCount(0);
  expect(await state(page)).toEqual(learning);
});
