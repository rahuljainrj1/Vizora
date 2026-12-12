const prefix = process.argv[2];
const variables = ["SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"];
const [rawURL, anon, service] = variables.map((name) => process.env[`${prefix}_${name}`]);

try {
  if (!rawURL || !anon || !service) {
    throw new Error(`Set ${variables.map((name) => `${prefix}_${name}`).join(", ")}.`);
  }

  const url = new URL(rawURL);
  if (!["http:", "https:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.username || url.password) {
    throw new Error("Use the API URL of a disposable loopback Supabase stack.");
  }

  // Disallow redirects before sending any key to a different origin.
  async function check(path, key, purpose) {
    let response;
    try {
      response = await fetch(new URL(path, url), {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      throw new Error(`${purpose} could not reach the loopback Supabase service.`);
    }
    if (!response.ok) throw new Error(`${purpose} returned HTTP ${response.status}. Check local keys and migrations.`);
  }

  await check("/auth/v1/settings", anon, "Auth readiness");
  await check(
    prefix === "CATALOGUE_TEST"
      ? "/rest/v1/ingestion_jobs?select=id&limit=0"
      : "/rest/v1/estimates?select=id&limit=0",
    service,
    "Database readiness",
  );
} catch (error) {
  console.error(`[${prefix} environment] ${error.message}`);
  process.exitCode = 1;
}
