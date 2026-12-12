import { defineConfig } from "@playwright/test";

const port = "3357";
const baseURL = "http://127.0.0.1:" + port;
const env = {
  VIZORA_CATALOGUE_TEST: "1",
  NEXT_PUBLIC_APP_URL: baseURL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.CATALOGUE_TEST_SUPABASE_URL ?? "",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.CATALOGUE_TEST_SUPABASE_ANON_KEY ?? "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.CATALOGUE_TEST_SUPABASE_SERVICE_ROLE_KEY ?? "",
};

export default defineConfig({
  testDir: "./tests",
  testMatch: "catalogue.e2e.spec.ts",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: { baseURL, channel: process.env.CATALOGUE_TEST_BROWSER_CHANNEL || undefined, screenshot: "only-on-failure", trace: "retain-on-failure" },
  webServer: {
    command: "node scripts/check-browser-test-db.mjs CATALOGUE_TEST && npm run dev:app -- --hostname 127.0.0.1 --port " + port,
    url: baseURL + "/login",
    env,
    timeout: 120_000,
  },
});
