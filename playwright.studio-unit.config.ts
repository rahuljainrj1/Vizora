import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  tsconfig: "./tests/tsconfig.studio.json",
  testMatch: ["studio-unit.spec.js", "studio-railing-flow.spec.js", "studio-kitchen-flow.spec.js"],
});
