import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests. Run against the preview with `bun run e2e`, or against the live
 * site with `E2E_BASE_URL=https://your-domain bun run e2e`.
 */
const baseURL = process.env["E2E_BASE_URL"] ?? "http://localhost:8080";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 2,
  // One retry: the preview dev server can stall under load; a retry pass is reported as "flaky".
  retries: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "/tmp/playwright-report" }]],
  outputDir: "/tmp/playwright-results",
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop-chrome", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "tablet-ipad", use: { ...devices["iPad (gen 7)"] } },
    { name: "phone-android", use: { ...devices["Pixel 7"] } },
    { name: "phone-iphone", use: { ...devices["iPhone 14"] } },
    { name: "phone-small", use: { ...devices["iPhone SE"], viewport: { width: 320, height: 568 } } },
  ],
});
