import { currentXP, discoveryControls } from "./helpers/navigation";
import { waitForOfflineReady } from "./helpers/offline";
import { test, expect, type Page } from "@playwright/test";
import { allClips } from "../../src/learning/content-registry";
import { createInitialProgress } from "../../src/learning/engine";
import {
  STORAGE_KEY,
  PREVIOUS_V3_STORAGE_KEY as PREVIOUS_STORAGE_KEY,
} from "../../src/learning/storage";
import { FEED_SOUND_KEY } from "../../src/feed/preferences";

async function ready(page: Page) {
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((node: HTMLVideoElement) => node.readyState),
    )
    .toBeGreaterThanOrEqual(2);
}

test("smooth next changes media once and answering pauses automatic advancement", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await ready(page);
  await page.locator("video").evaluate((node) => {
    const changes: string[] = [];
    (window as typeof window & { feedSources: string[] }).feedSources = changes;
    new MutationObserver((records) => {
      for (const record of records) {
        if (record.attributeName === "src")
          changes.push(node.getAttribute("src") ?? "");
      }
    }).observe(node, { attributes: true, attributeFilter: ["src"] });
  });
  await page.getByRole("button", { name: "下一条短片", exact: true }).click();
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[1].title,
  );
  await ready(page);
  await expect
    .poll(() =>
      page
        .locator(".feed-scroll")
        .evaluate((node) => Math.abs(node.scrollTop - node.clientHeight)),
    )
    .toBeLessThan(2);
  expect(
    await page.evaluate(
      () => (window as typeof window & { feedSources: string[] }).feedSources,
    ),
  ).toEqual([allClips[1].videoSrc]);
  const option = page.locator(".quick-options button").first();
  await option.click();
  await discoveryControls(page);
  await expect(
    page.getByRole("button", { name: "连续播放已关", exact: true }),
  ).toBeVisible();
  expect(
    await page
      .locator("video")
      .evaluate((node: HTMLVideoElement) => node.paused),
  ).toBe(true);
  // A late ended event must preserve the selected answer and current question.
  await page.locator("video").dispatchEvent("ended");
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[1].title,
  );
  await expect(option).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "检查我的理解" }),
  ).toBeEnabled();
});
async function jump(page: Page, index: number) {
  await page
    .locator(".feed-scroll")
    .evaluate(
      (node, index) =>
        node.scrollTo({ top: node.clientHeight * index, behavior: "instant" }),
      index,
    );
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[index].title,
  );
  await ready(page);
}

test("sound defaults on when allowed and a user mute choice survives reopening", async ({
  page,
}, testInfo) => {
  await page.goto("/?view=feed");
  await ready(page);
  const gate = page.getByRole("button", { name: "点击开启声音", exact: true });
  if (await gate.isVisible()) await gate.click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((node: HTMLVideoElement) => node.muted),
    )
    .toBe(false);
  await expect(
    page.getByRole("button", { name: "关闭短片声音", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭短片声音", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate((key) => localStorage.getItem(key), FEED_SOUND_KEY),
    )
    .toBe("off");
  await page.reload();
  await ready(page);
  await expect
    .poll(() =>
      page.locator("video").evaluate((node: HTMLVideoElement) => node.muted),
    )
    .toBe(true);
  await expect(page.locator(".feed-library-summary")).toContainText(
    String(allClips.length),
  );
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-feed-library.png`,
    animations: "disabled",
  });
});

test("continuous playback records watching without XP and keeps the same player and speed", async ({
  page,
}) => {
  await page.goto("/?view=feed");
  await discoveryControls(page);
  await ready(page);
  // Reveal all controls before clicking: scrolling a clipped control into view
  // can itself be a legitimate swipe to the next native snap item.
  await page.locator(".shorts-stage").scrollIntoViewIfNeeded();
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[0].title,
  );
  await page
    .locator("video")
    .evaluate((node) =>
      node.setAttribute("data-player-identity", "persistent"),
    );
  await page.getByRole("button", { name: "切换短片速度" }).click();
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[0].title,
  );
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((node: HTMLVideoElement) => node.playbackRate),
    )
    .toBe(0.75);
  await page.locator("video").evaluate(async (node: HTMLVideoElement) => {
    node.muted = true;
    node.currentTime = 17.9;
    await node.play();
  });
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[1].title,
  );
  await ready(page);
  await expect(page.locator("video")).toHaveAttribute(
    "data-player-identity",
    "persistent",
  );
  await expect(page.locator("video")).toHaveCount(1);
  await expect
    .poll(() =>
      page
        .locator("video")
        .evaluate((node: HTMLVideoElement) => node.playbackRate),
    )
    .toBe(0.75);
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) ?? "{}").experience
            ?.watchedClipIds,
        STORAGE_KEY,
      ),
    )
    .toContain(allClips[0].id);
  await expect.poll(() => currentXP(page)).toBe("0");
  // Passive exposure is saved separately; watching is not speaking evidence.
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).practice.attempts,
      STORAGE_KEY,
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "连续播放已开", exact: true }).click();
  await page.locator("video").evaluate(async (node: HTMLVideoElement) => {
    node.muted = true;
    node.currentTime = 17.9;
    await node.play();
  });
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) ?? "{}").experience
            ?.watchedClipIds?.length,
        STORAGE_KEY,
      ),
    )
    .toBe(2);
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[1].title,
  );
});

test("native scrolling reaches later real videos and can replay them offline from the full cache", async ({
  page,
  context,
}) => {
  await page.goto("/?view=feed");
  await waitForOfflineReady(page);
  await jump(page, allClips.length - 1);
  const box = await page.locator(".feed-scroll").boundingBox();
  const video = await page.locator("video").boundingBox();
  expect(Math.abs(video!.y - box!.y)).toBeLessThan(2);
  expect(Math.abs(video!.height - box!.height)).toBeLessThan(2);
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) ?? "{}").experience?.lastClipId,
        STORAGE_KEY,
      ),
    )
    .toBe(allClips[allClips.length - 1].id);
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await expect(page.locator(".short-companion>h2")).toHaveText(
    allClips[allClips.length - 1].title,
  );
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
  const range = await page.evaluate(
    async (url) => {
      const r = await fetch(url, { headers: { Range: "bytes=0-99" } });
      return { status: r.status, bytes: (await r.arrayBuffer()).byteLength };
    },
    allClips[allClips.length - 1].videoSrc,
  );
  expect(range).toEqual({ status: 206, bytes: 100 });
});

test("a fully watched library is honestly a review round and v3 progress remains unchanged", async ({
  page,
}) => {
  const old = {
    ...createInitialProgress(),
    version: 3,
    experience: { ...createInitialProgress().experience },
  };
  delete (old.experience as Partial<typeof old.experience>).watchedClipIds;
  await page.addInitScript(
    ({ current, previous, data }) => {
      if (!localStorage.getItem(previous))
        localStorage.setItem(previous, JSON.stringify(data));
    },
    { current: STORAGE_KEY, previous: PREVIOUS_STORAGE_KEY, data: old },
  );
  await page.goto("/?view=feed");
  await ready(page);
  expect(
    await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY),
  ).toBeNull();
  await page.locator("video").evaluate(async (node: HTMLVideoElement) => {
    node.muted = true;
    node.currentTime = 17.9;
    await node.play();
  });
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) ?? "{}").experience
            ?.watchedClipIds?.length,
        STORAGE_KEY,
      ),
    )
    .toBe(1);
  await page.evaluate(
    ({ key, ids, last }) => {
      const p = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(
        key,
        JSON.stringify({
          ...p,
          experience: {
            ...p.experience,
            watchedClipIds: ids,
            lastClipId: last,
          },
        }),
      );
    },
    {
      key: STORAGE_KEY,
      ids: allClips.map((c) => c.id),
      last: allClips[allClips.length - 1].id,
    },
  );
  await page.reload();
  await ready(page);
  await expect(page.locator(".feed-library-summary")).toContainText("复习轮 1");
  await page.getByRole("button", { name: "开始复习轮", exact: true }).click();
  await expect(page.locator(".feed-library-summary")).toContainText("复习轮 2");
  await expect.poll(() => currentXP(page)).toBe("0");
  expect(
    await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!),
      PREVIOUS_STORAGE_KEY,
    ),
  ).toEqual(old);
});
