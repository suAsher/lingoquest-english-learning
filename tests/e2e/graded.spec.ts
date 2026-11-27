import { currentXP } from "./helpers/navigation";
import { navigate, legacyMode } from "./helpers/navigation";
import { test, expect, type Page } from "@playwright/test";
import { learningUnits } from "../../src/path";
import { createInitialProgress } from "../../src/learning/engine";
import { submitActivityAnswer } from "../../src/learning/experience";
import { stageCheckpoints } from "../../src/curriculum/checkpoints";
import {
  STORAGE_KEY,
  PREVIOUS_V4_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
} from "../../src/learning/storage";
import { getStageStats } from "../../src/learning/graded-curriculum";
import { allClips } from "../../src/learning/content-registry";
import { completeCourse, completeScenario } from "./helpers/activities";

async function nav(page: Page, name: string) {
  await navigate(page, name);
}
async function openUnit(page: Page, index: number) {
  const unit = learningUnits[index];
  await nav(page, "冒险地图");
  await page
    .getByRole("button", {
      name: `第${unit.day}单元：${unit.title}`,
      exact: true,
    })
    .click();
  await expect(page.locator("#selected-unit-title")).toHaveText(unit.title);
}

test("discovery exposes advanced courses, conversations and the actual matching video", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  const advanced = learningUnits[25];
  await legacyMode(page, "轻课堂");
  await page
    .getByRole("group", { name: "课程学习阶段" })
    .getByRole("button", { name: "连贯沟通", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /^开始微课：/ })).toHaveCount(
    6,
  );
  await page
    .getByRole("button", {
      name: `开始微课：${advanced.course.title}`,
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText(advanced.course.title);
  await page.getByRole("button", { name: "退出练习", exact: true }).click();
  await legacyMode(page, "剧情闯关");
  await page
    .getByRole("group", { name: "剧情学习阶段" })
    .getByRole("button", { name: "连贯沟通", exact: true })
    .click();
  await expect(page.getByRole("button", { name: /^进入情景：/ })).toHaveCount(
    6,
  );
  await page
    .getByRole("button", {
      name: `进入情景：${advanced.scenario.title}`,
      exact: true,
    })
    .click();
  await expect(page.getByRole("dialog")).toContainText(advanced.scenario.title);
  await page.getByRole("button", { name: "退出练习", exact: true }).click();
  await legacyMode(page, "随心刷");
  await page
    .getByRole("group", { name: "短片学习阶段" })
    .getByRole("button", { name: "连贯沟通", exact: true })
    .click();
  const clip = allClips.find(
    (clip) => clip.courseId === learningUnits[20].course.id,
  )!;
  await expect(page.locator(".short-companion>h2")).toHaveText(clip.title);
  await expect(page.locator(".clip-level")).toContainText("A2");
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate(
          (node: HTMLVideoElement) =>
            new URL(node.currentSrc || location.href).pathname,
        ),
    )
    .toBe(clip.videoSrc);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((node: HTMLVideoElement) => node.readyState),
    )
    .toBeGreaterThanOrEqual(2);
  await page.locator("video").evaluate(async (node: HTMLVideoElement) => {
    node.muted = true;
    node.currentTime = 8;
    await node.play();
  });
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((node: HTMLVideoElement) => node.currentTime),
    )
    .toBeGreaterThan(8);
  await page.getByRole("button", { name: "学习对应课程", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    learningUnits[20].course.title,
  );
});

test("the complete map opens longer graded texts, grammar and a real retelling mode", async ({
  page,
}, info) => {
  await page.goto("/?view=feed");
  await nav(page, "冒险地图");
  await expect(page.getByRole("button", { name: /^第\d+单元：/ })).toHaveCount(
    26,
  );
  await openUnit(page, 25);
  const study = learningUnits[25].study!;
  const lab = page.locator(".reading-lab");
  await expect(lab.locator(".reading-paragraph")).toHaveCount(
    study.paragraphs.length,
  );
  await expect(lab.locator(".reading-grammar article")).toHaveCount(2);
  await lab.getByRole("button", { name: "纯英文", exact: true }).click();
  await expect(lab.locator(".reading-translation")).toHaveCount(0);
  await expect(lab.locator(".reading-text")).toContainText(
    study.paragraphs[0].en,
  );
  await lab.getByRole("button", { name: "提示复述", exact: true }).click();
  await expect(lab.locator(".reading-text")).toHaveCount(0);
  await expect(lab.locator(".reading-retell")).toContainText(
    study.transferPrompt,
  );
  await expect(lab.locator(".reading-retell li")).toHaveCount(
    study.retellCues.length,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await lab.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: `test-results/${info.project.name}-graded-reading.png`,
    animations: "disabled",
  });
  await expect.poll(() => currentXP(page)).toBe("0");
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
    STORAGE_KEY,
  );
  expect(saved?.experience.completedActivities ?? []).toEqual([]);
});

test("a new unit teaches six checks and four replies while migrating v4 without overwriting it", async ({
  page,
  context,
}) => {
  const old = { ...createInitialProgress(), version: 4, name: "原来的学习者" };
  const original = JSON.stringify(old);
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    { key: PREVIOUS_STORAGE_KEY, value: original },
  );
  await page.goto("/?view=feed");
  await openUnit(page, 14);
  const unit = learningUnits[14];
  await page
    .getByRole("button", { name: "学习词句与听读", exact: true })
    .click();
  await completeCourse(page, unit.course);
  await expect.poll(() => currentXP(page)).toBe("15");
  await page
    .getByRole("button", { name: "练习本单元对话", exact: true })
    .click();
  await completeScenario(page, unit.scenario);
  await expect.poll(() => currentXP(page)).toBe("35");
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    STORAGE_KEY,
  );
  expect(saved.version).toBe(12);
  expect(saved.experience.sessions[`course:${unit.course.id}`].index).toBe(6);
  expect(saved.experience.sessions[`scenario:${unit.scenario.id}`].index).toBe(
    4,
  );
  expect(Object.keys(saved.reviews)).toHaveLength(6);
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      PREVIOUS_STORAGE_KEY,
    ),
  ).toBe(original);
  const older = await context.newPage();
  await older.goto("/");
  await older.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: PREVIOUS_STORAGE_KEY,
    value: JSON.stringify({ ...old, name: "旧窗口改名" }),
  });
  await expect.poll(() => currentXP(page)).toBe("35");
  await page.reload();
  await expect.poll(() => currentXP(page)).toBe("35");
  await openUnit(page, 14);
  await expect(page.getByText("本单元已完成", { exact: true })).toBeVisible();
});

test("the recommendation includes a new-context stage check before the next stage", async ({
  page,
}) => {
  let progress = createInitialProgress();
  for (const unit of learningUnits.filter((unit) => unit.day <= 14)) {
    for (const check of unit.course.checks)
      progress = submitActivityAnswer(
        progress,
        `course:${unit.course.id}`,
        check.answer,
      ).progress;
    for (const step of unit.scenario.steps)
      progress = submitActivityAnswer(
        progress,
        `scenario:${unit.scenario.id}`,
        step.acceptedAnswers?.[0] ??
          step.options.find((option) => option.correct)!.text,
      ).progress;
  }
  await page.addInitScript(
    ({ key, value }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    },
    { key: STORAGE_KEY, value: JSON.stringify(progress) },
  );
  await page.goto("/?view=feed");
  await nav(page, "开口计划");
  await expect(page.locator(".path-overview")).toContainText(
    "入门开口 · 换场景自测",
  );
  await page.getByRole("button", { name: "开始推荐练习", exact: true }).click();
  await completeCourse(page, stageCheckpoints[0]);
  await expect(page.locator(".path-overview")).toContainText("第 15 单元");
  await expect.poll(() => currentXP(page)).toBe(String(progress.xp + 15));
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    STORAGE_KEY,
  );
  expect(getStageStats(saved, "foundation").completed).toBe(true);
});
