import { defineConfig } from "@playwright/test";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// Private, disposable state; never read the deployment's environment or database.
process.env.LINGOQUEST_E2E_DIR ||= mkdtempSync(
  join(tmpdir(), "lingoquest-accounts-e2e-"),
);

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "accounts.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  expect: { timeout: 10000 },
  reporter: "list",
  outputDir: "test-results/accounts",
  use: {
    baseURL: "http://localhost:4175",
    // Past the one question a newcomer is asked.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: "http://localhost:4175",
          localStorage: [{ name: "lingoquest.start", value: "skip" }],
        },
      ],
    },
    channel: "chrome",
    viewport: { width: 1440, height: 1080 },
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/account-e2e-server.mjs",
    url: "http://localhost:4175/api/health",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
