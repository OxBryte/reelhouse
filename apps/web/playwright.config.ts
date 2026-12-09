import { defineConfig, devices } from "@playwright/test";
import { E2E_PORT, E2E_URL, serverEnv } from "./e2e/env";

const ci = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: ci ? 2 : 4,
  reporter: ci ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: E2E_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Locally, use the Chrome that's already installed; CI installs Playwright's own.
    ...(ci ? {} : { channel: "chrome" }),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...(ci ? {} : { channel: "chrome" }) }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"], ...(ci ? {} : { channel: "chrome" }) }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    // A production build, on its own port, database and build folder.
    command: `node e2e/reset-db.mts && next build && next start --port ${E2E_PORT}`,
    url: `${E2E_URL}/login`,
    env: serverEnv,
    reuseExistingServer: !ci && process.env.E2E_FRESH !== "1",
    timeout: 240_000,
    stdout: "pipe",
  },
});
