import { test, expect, type Page } from "@playwright/test";
import { installScriptSpeech, speechState } from "./helpers/script-media";

// These tests inject Web Speech API failures. Native engine verification is separate.
const FIRST = "Technical account managers help customers.";
const SECOND = "We enjoy learning English.";

async function openPractice(page: Page, error?: string) {
  await installScriptSpeech(page, {
    voiceErrors: error ? { "test-samantha": error } : {},
  });
  await page.goto("/#/scripts");
  await page.getByRole("button", { name: "新建讲稿", exact: true }).click();
  await page.getByLabel("讲稿标题", { exact: true }).fill("Playback recovery");
  await page.getByLabel("英文原稿", { exact: true }).fill(`${FIRST} ${SECOND}`);
  await page.getByRole("button", { name: "保存讲稿", exact: true }).click();
  await expect(page.getByLabel("当前练习句子", { exact: true })).toHaveText(
    FIRST,
  );
}

async function completeSpeech(page: Page) {
  await page.evaluate(() => {
    const state = (
      window as unknown as {
        __scriptSpeech: { finishSpeech(): void };
      }
    ).__scriptSpeech;
    state.finishSpeech();
  });
}

test("a failed local voice recovers the same slow word, then context and sentence playback", async ({
  page,
}) => {
  await openPractice(page, "voice-unavailable");
  await page
    .getByRole("button", { name: "练习单词：Technical", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "单词跟读", exact: true });
  await panel.getByRole("button", { name: "慢速听词", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.length)
    .toBe(2);
  expect((await speechState(page)).spoken).toEqual([
    {
      text: "Technical",
      rate: 0.65,
      voiceName: "Samantha",
      voiceURI: "test-samantha",
    },
    {
      text: "Technical",
      rate: 0.65,
      voiceName: "Daniel",
      voiceURI: "test-daniel",
    },
  ]);
  await expect(
    page.getByRole("status").filter({ hasText: /本次改用.*Daniel/ }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // Late callbacks belonging to the failed Samantha attempt cannot finish Daniel.
  await page.evaluate(() => {
    (
      window as unknown as {
        __scriptSpeech: { replayFailedEvents(): void };
      }
    ).__scriptSpeech.replayFailedEvents();
  });
  await expect(
    page.getByRole("status").filter({ hasText: "正在播放单词：Technical" }),
  ).toBeVisible();
  expect((await speechState(page)).spoken).toHaveLength(2);
  await completeSpeech(page);
  await expect(
    page.getByRole("status").filter({ hasText: "正在播放单词" }),
  ).toHaveCount(0);

  await panel.getByRole("button", { name: "放回原句听", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.voiceName)
    .toBe("Daniel");
  expect((await speechState(page)).spoken.at(-1)?.text).toBe(FIRST);
  await completeSpeech(page);
  await panel
    .getByRole("button", { name: "返回整句练习", exact: true })
    .click();
  await page.getByRole("button", { name: "下一句", exact: true }).click();
  await expect(page.getByLabel("当前练习句子", { exact: true })).toHaveText(
    SECOND,
  );
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect
    .poll(async () => (await speechState(page)).spoken.at(-1)?.voiceName)
    .toBe("Daniel");
  expect((await speechState(page)).spoken.at(-1)?.text).toBe(SECOND);
  await completeSpeech(page);
});

test("a browser permission error explains the action and does not cycle through voices", async ({
  page,
}) => {
  await openPractice(page, "not-allowed");
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("not-allowed");
  await expect(page.getByRole("alert")).toContainText(/允许|声音|播放/);
  await expect(
    page.getByRole("status").filter({ hasText: "正在播放第" }),
  ).toHaveCount(0);
  await page.clock.install();
  await page.clock.fastForward(3000);
  expect((await speechState(page)).spoken).toHaveLength(1);
});

test("stopping a pending voice recovery prevents any delayed restart", async ({
  page,
}) => {
  await openPractice(page, "voice-unavailable");
  await page.clock.install();
  await page.clock.pauseAt(new Date());
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  expect((await speechState(page)).spoken).toHaveLength(1);
  await page.getByRole("button", { name: "停止示范", exact: true }).click();
  await page.clock.fastForward(3000);
  expect((await speechState(page)).spoken).toHaveLength(1);
  await expect(
    page.getByRole("status").filter({ hasText: "正在播放第" }),
  ).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("an interrupted native reading stops cleanly without a false device fault", async ({
  page,
}) => {
  await openPractice(page);
  await page.getByRole("button", { name: "听这一句", exact: true }).click();
  await page.evaluate(() => {
    (
      window as unknown as {
        __scriptSpeech: { failSpeech(error: string): void };
      }
    ).__scriptSpeech.failSpeech("interrupted");
  });
  await expect(
    page.getByRole("status").filter({ hasText: "正在播放第" }),
  ).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect((await speechState(page)).spoken).toHaveLength(1);
});
