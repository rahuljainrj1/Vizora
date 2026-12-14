import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const [workdir, suite, ...args] = process.argv.slice(2);
const suites = {
  catalogue: ["CATALOGUE_TEST", "test:catalogue:e2e"],
  estimates: ["ESTIMATE_TEST", "test:estimates"],
  "customer-session": ["CUSTOMER_SESSION_TEST", "test:customer-session"],
};

try {
  if (!workdir || !Object.hasOwn(suites, suite)) {
    throw new Error("Usage: node scripts/run-local-browser-tests.mjs <Supabase workdir> <catalogue|estimates|customer-session> [Playwright args]");
  }
  const [prefix, command] = suites[suite];
  const project = resolve(workdir);
  const native = process.env.VIZORA_TEST_SUPABASE_RUNTIME === "native";
  const statusCommand = native
    ? ["supabase@3.6.0", "stack", "status", "--output-format", "json"]
    : ["supabase@2.78.1", "status", "--output", "json"];
  let status;
  try {
    const result = JSON.parse(execFileSync("npx", [
      "--yes", ...statusCommand, "--workdir", project,
    ], { cwd: project, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    status = native ? result.env : result;
  } catch {
    throw new Error("Could not read status from the dedicated local Supabase project.");
  }

  if (!status?.API_URL || !status.ANON_KEY || !status.SERVICE_ROLE_KEY) {
    throw new Error("The local Supabase stack did not report its API URL and test keys.");
  }
  const env = {
    ...process.env,
    [`${prefix}_SUPABASE_URL`]: status.API_URL,
    [`${prefix}_SUPABASE_ANON_KEY`]: status.ANON_KEY,
    [`${prefix}_SUPABASE_SERVICE_ROLE_KEY`]: status.SERVICE_ROLE_KEY,
    [`${prefix}_BROWSER_CHANNEL`]: process.env[`${prefix}_BROWSER_CHANNEL`] ?? "chrome",
  };
  const result = spawnSync("npm", ["run", command, "--", ...args], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
