import { defineConfig } from "@playwright/test";

const deployedURL = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  testIgnore: ["**/accounts.spec.ts", "**/personal-scripts.spec.ts"],
  fullyParallel: true,
  workers: 2,
  // A fresh public context downloads the entire graded offline library.
  timeout: deployedURL ? 300000 : 30000,
  expect: { timeout: deployedURL ? 15000 : 5000 },
  reporter: "list",
  use: {
    baseURL: deployedURL || "http://localhost:4173",
    // The older practice units sit in a collapsed section on the home page since 0.20;
    // these specs were written against them, so start with that section expanded.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: deployedURL
            ? new URL(deployedURL).origin
            : "http://localhost:4173",
          localStorage: [
            { name: "lingoquest.home.legacy", value: "open" },
            // Past the one question a newcomer is asked; starter.spec.ts covers it.
            { name: "lingoquest.start", value: "skip" },
          ],
        },
      ],
    },
    channel: "chrome",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1080 } } },
    {
      name: "mobile",
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: deployedURL
    ? undefined
    : {
        command: "npm run preview -- --port 4173",
        port: 4173,
        reuseExistingServer: false,
      },
});
