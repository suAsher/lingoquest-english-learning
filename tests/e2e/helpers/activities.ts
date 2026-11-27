import { expect, type Page } from "@playwright/test";
import type { MicroCourse, Scenario } from "../../../src/experience/types";
import type { Exercise } from "../../../src/learning/types";

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, "")
    .replace(/\s+/g, " ")
    .trim();
function orderedTokens(exercise: Exercise): string[] {
  const target = normalize(exercise.answer);
  const find = (
    remaining: string[],
    selected: string[],
  ): string[] | undefined => {
    const prefix = normalize(selected.join(" "));
    if (prefix === target) return selected;
    for (let index = 0; index < remaining.length; index++) {
      const next = [...selected, remaining[index]];
      if (!target.startsWith(normalize(next.join(" ")))) continue;
      const found = find(
        remaining.filter((_, at) => at !== index),
        next,
      );
      if (found) return found;
    }
  };
  const result = find(exercise.options, []);
  if (!result) throw new Error(`Unbuildable answer: ${exercise.id}`);
  return result;
}

export async function completeCourse(page: Page, course: MicroCourse) {
  const dialog = page.getByRole("dialog");
  for (let index = 0; index < course.slides.length; index++)
    await dialog
      .getByRole("button", {
        name: index === course.slides.length - 1 ? "开始小练习" : "继续学一点",
        exact: true,
      })
      .click();
  for (const [index, exercise] of course.checks.entries()) {
    if (exercise.type === "build") {
      for (const token of orderedTokens(exercise))
        await dialog
          .locator(".activity-word-bank button:not(:disabled)")
          .getByText(token, { exact: true })
          .first()
          .click();
    } else {
      if (exercise.type === "listen")
        await dialog
          .getByRole("button", { name: "无法播放？查看原句" })
          .click();
      await dialog
        .locator(".activity-choice-list")
        .getByRole("button", { name: exercise.answer, exact: false })
        .click();
    }
    await dialog.getByRole("button", { name: "检查答案", exact: true }).click();
    if (index < course.checks.length - 1)
      await dialog
        .getByRole("button", { name: "继续练习", exact: true })
        .click();
  }
  await expect(
    dialog.getByRole("heading", { name: "这个表达，现在会用了。" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "带着这个表达，继续探索" }).click();
}

export async function completeScenario(page: Page, scenario: Scenario) {
  const dialog = page.getByRole("dialog");
  for (const [index, step] of scenario.steps.entries()) {
    if (step.acceptedAnswers?.length)
      await dialog.getByLabel("用英语回应").fill(step.acceptedAnswers[0]);
    else
      await dialog
        .getByRole("button", {
          name: step.options.find((option) => option.correct)!.text,
          exact: true,
        })
        .click();
    await dialog.getByRole("button", { name: "确认回应", exact: true }).click();
    if (index < scenario.steps.length - 1)
      await dialog
        .getByRole("button", { name: "继续对话", exact: true })
        .click();
  }
  await expect(
    dialog.getByRole("heading", { name: "这段对话，你做到了。" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "带着这个表达，继续探索" }).click();
}
