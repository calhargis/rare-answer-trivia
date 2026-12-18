import { defineConfig, devices } from "@playwright/test";

// Run `pnpm e2e:build` first: the web server serves a production build of the
// fixture games, with the in-memory Redis and a pinned server clock.
const port = Number(process.env.PORT ?? 3100);
export const TEST_NOW = "2027-01-10T15:00:00Z";

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${port}`, timezoneId: "America/Denver" },
  projects: [
    {
      name: "phone-390x844",
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "phone-390x664",
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `pnpm start --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: { REDIS_MOCK: "1", TEST_NOW, GAMES_DIR: "tests/fixtures/games" },
  },
});
