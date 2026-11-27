import { expect, type Page } from "@playwright/test";

/** Keep the selected clip stable during a real, potentially slow first download. */
export async function waitForOfflineReady(page: Page) {
  const continuous = page.getByRole("button", {
    name: "连续播放已开",
    exact: true,
  });
  if (await continuous.isVisible()) await continuous.click();
  const video = page.locator("video");
  if (await video.count())
    await video.evaluate((node: HTMLVideoElement) => node.pause());
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
}
