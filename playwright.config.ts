import { defineConfig, devices } from "@playwright/test";

// Run `pnpm e2e:build` first: the web servers serve a production build of the
// fixture games with a pinned server clock. One uses the in-memory Redis; the
// other points at an unreachable Upstash with a bad token ("Redis down").
const port = Number(process.env.PORT ?? 3100);
const downPort = port + 1;
export const TEST_NOW = "2027-01-10T15:00:00Z";
const common = {
  ALLOW_TEST_CLOCK: "1",
  TEST_NOW,
  GAMES_DIR: "tests/fixtures/games",
};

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
      testIgnore: /redis-down/,
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: "phone-390x664",
      testIgnore: /redis-down/,
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    {
      name: "desktop",
      testIgnore: /redis-down/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "redis-down",
      testMatch: /redis-down/,
      use: {
        ...devices["iPhone 13"],
        browserName: "chromium",
        baseURL: `http://127.0.0.1:${downPort}`,
      },
    },
  ],
  webServer: [
    {
      command: `pnpm start --port ${port}`,
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { ...common, REDIS_MOCK: "1" },
    },
    {
      command: `pnpm start --port ${downPort}`,
      url: `http://127.0.0.1:${downPort}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...common,
        KV_REST_API_URL: "http://127.0.0.1:9",
        KV_REST_API_TOKEN: "bad-token",
      },
    },
  ],
});
