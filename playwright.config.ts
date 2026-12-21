import { defineConfig, devices } from "@playwright/test";

// BASE_URL set (009): run only the production smoke spec against that URL, with no dev server,
// so the dev-only specs can never be pointed at production.
const prodBaseURL = process.env.BASE_URL || undefined;
const baseURL = prodBaseURL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: { baseURL, trace: "on-first-retry" },
  ...(prodBaseURL
    ? { testMatch: /prod-smoke\.spec\.ts$/ }
    : {
        webServer: {
          command: "pnpm dev",
          url: baseURL,
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }),
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    {
      name: "mobile-landscape",
      use: { ...devices["Pixel 7"], viewport: { width: 915, height: 412 } },
    },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
});
