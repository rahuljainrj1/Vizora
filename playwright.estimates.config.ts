import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3361";

export default defineConfig({
  testDir: "./tests",
  testMatch: "estimates.e2e.spec.ts",
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 45_000 },
  use: { baseURL, channel: process.env.ESTIMATE_TEST_BROWSER_CHANNEL || undefined, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/check-browser-test-db.mjs ESTIMATE_TEST && npm run dev:app -- --hostname 127.0.0.1 --port 3361",
    url: baseURL + "/login",
    env: {
      VIZORA_ESTIMATES_TEST: "1",
      NEXT_PUBLIC_APP_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: process.env.ESTIMATE_TEST_SUPABASE_URL ?? "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.ESTIMATE_TEST_SUPABASE_ANON_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.ESTIMATE_TEST_SUPABASE_SERVICE_ROLE_KEY ?? "",
    },
    timeout: 120_000,
  },
});
