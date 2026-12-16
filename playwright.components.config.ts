import { defineConfig } from "@playwright/test";

const localURL = "http://127.0.0.1:3377";
const baseURL = process.env.VIZORA_COMPONENT_TEST_URL ?? localURL;

export default defineConfig({
  testDir: "./tests",
  testMatch: ["components.e2e.spec.ts", "public-qa.e2e.spec.ts"],
  workers: 1,
  use: { screenshot: "only-on-failure", trace: "retain-on-failure", baseURL, channel: process.env.VIZORA_COMPONENT_BROWSER_CHANNEL ?? "chrome" },
  webServer: process.env.VIZORA_COMPONENT_TEST_URL ? undefined : {
    command: "npm run dev:app -- --hostname 127.0.0.1 --port 3377",
    url: localURL + "/demo/selection",
    timeout: 120_000,
    env: { VIZORA_COMPONENT_TEST: "1", NEXT_PUBLIC_CATALOGUE_BROWSER: "1" },
  },
});
