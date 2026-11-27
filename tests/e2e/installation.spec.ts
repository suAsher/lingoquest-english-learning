import { waitForOfflineReady } from "./helpers/offline";
import { test, expect } from "@playwright/test";

test("secure app satisfies Chrome PWA installation requirements", async ({
  playwright,
  baseURL,
}, testInfo) => {
  // Normal persistent profiles can install PWAs; isolated test contexts are
  // incognito and Chrome intentionally disables installation there.
  const context = await playwright.chromium.launchPersistentContext(
    testInfo.outputPath("install-profile"),
    {
      channel: "chrome",
      viewport: testInfo.project.use.viewport,
      isMobile: Boolean(testInfo.project.use.isMobile),
      hasTouch: Boolean(testInfo.project.use.hasTouch),
    },
  );
  try {
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(baseURL!);
    await waitForOfflineReady(page);
    expect(await page.evaluate(() => window.isSecureContext)).toBe(true);

    const client = await context.newCDPSession(page);
    await client.send("Page.enable");
    const { installabilityErrors } = await client.send(
      "Page.getInstallabilityErrors",
    );
    expect(installabilityErrors).toEqual([]);

    const manifestResponse = await page.request.get("/manifest.webmanifest");
    expect(manifestResponse.ok()).toBe(true);
    expect(manifestResponse.headers()["content-type"]).toContain(
      "application/manifest+json",
    );
    const manifest = await manifestResponse.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    for (const icon of manifest.icons) {
      const response = await page.request.get(icon.src);
      expect(response.ok(), icon.src).toBe(true);
      expect(response.headers()["content-type"]).toContain("image/png");
    }
  } finally {
    await context.close();
  }
});
