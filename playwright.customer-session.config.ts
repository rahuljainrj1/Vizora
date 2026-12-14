import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:3362";

export default defineConfig({
  testDir: "./tests",
  testMatch: "customer-session.e2e.spec.ts",
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  outputDir: "test-results/customer-session",
  use: {
    baseURL,
    channel: process.env.CUSTOMER_SESSION_TEST_BROWSER_CHANNEL || undefined,
    video: "on",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/check-browser-test-db.mjs CUSTOMER_SESSION_TEST && npm run dev:app -- --hostname 127.0.0.1 --port 3362",
    url: baseURL + "/login",
    env: {
      NEXT_PUBLIC_APP_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: process.env.CUSTOMER_SESSION_TEST_SUPABASE_URL ?? "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.CUSTOMER_SESSION_TEST_SUPABASE_ANON_KEY ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.CUSTOMER_SESSION_TEST_SUPABASE_SERVICE_ROLE_KEY ?? "",
    },
    timeout: 120_000,
  },
});
