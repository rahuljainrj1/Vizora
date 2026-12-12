import { defineConfig } from "@playwright/test";

const port = 3358;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  testMatch: "studio*.spec.{ts,js}",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  snapshotPathTemplate: "{testDir}/studio-reference/{arg}{ext}",
  use: {
    baseURL,
    channel: process.env.STUDIO_BROWSER_CHANNEL ?? "chrome",
    viewport: { width: 1440, height: 960 },
    deviceScaleFactor: 1,
    screenshot: "only-on-failure", trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run dev:app -- --webpack --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/studio-test`,
    env: { VIZORA_STUDIO_TEST: "1" },
    timeout: 90_000,
  },
});
