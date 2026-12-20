import { defineConfig, devices } from "@playwright/test";

// Chrome from a fixed place (PW_CHROMIUM_PATH), only for the Chrome-engine projects.
const chrome = process.env.PW_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } : {};

// Browser tests for the most important flows. They run against the TEST app (scripts/test-server.sh).
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.TEST_BASE_URL ?? "http://localhost:3100",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // The staging copy (scripts/staging/run.sh) uses Caddy's own test certificate.
    ignoreHTTPSErrors: !!process.env.TEST_IGNORE_HTTPS_ERRORS,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...chrome } },
    { name: "phone", use: { ...devices["Pixel 7"], ...chrome }, grep: /@phone/ },
    // Small phone and tablet screens (Chrome engine, so they also run on a computer without other browsers).
    {
      name: "small-phone",
      use: { ...devices["iPhone SE"], browserName: "chromium", defaultBrowserType: "chromium", ...chrome },
      grep: /@phone/,
    },
    {
      name: "tablet",
      use: { ...devices["iPad Mini"], browserName: "chromium", defaultBrowserType: "chromium", ...chrome },
      grep: /@phone/,
    },
    // Firefox and Safari's engine (WebKit). GitHub runs them (PW_ALL_BROWSERS=1). On a computer, install them first:
    //   npx playwright install firefox webkit
    ...(process.env.PW_ALL_BROWSERS
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "safari", use: { ...devices["Desktop Safari"] } },
          { name: "iphone", use: { ...devices["iPhone 14"] }, grep: /@phone/ },
        ]
      : []),
  ],
});
