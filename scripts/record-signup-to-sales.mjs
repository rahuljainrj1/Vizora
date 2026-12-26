import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const baseURL = process.env.VIZORA_RECORD_BASE_URL ?? "http://localhost:3360";
const output = join(process.cwd(), "test-results/videos");
const quick = process.env.VIZORA_RECORD_FIRST_LINK === "1";
const mobile = process.env.VIZORA_RECORD_MOBILE === "1";
const videoName = mobile ? "mobile-sales-workflow-blocked.webm" : "signup-to-sales-sales-outcome-blocked.webm";
const traceName = mobile ? "mobile-sales-workflow.trace.zip" : "signup-to-sales-sales-outcome.trace.zip";
const logName = mobile ? "mobile-sales-workflow.log" : "signup-to-sales-recording.log";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 };
const context = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile,
  recordVideo: { dir: output, size: viewport } });
await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
const page = await context.newPage();
const log = [];
const stages = [];
page.on("response", response => {
  const timing = response.headers()["server-timing"];
  if (timing) log.push(`SERVER_TIMING ${new URL(response.url()).pathname} ${timing}`);
});
for (const [event, fn] of [
  ["console", msg => { if (["error", "warning"].includes(msg.type())) log.push(`${new Date().toISOString()} console.${msg.type()} ${msg.text()}`); }],
  ["pageerror", err => log.push(`${new Date().toISOString()} pageerror ${err.message}`)],
  ["requestfailed", req => log.push(`${new Date().toISOString()} requestfailed ${req.method()} ${req.url()} ${req.failure()?.errorText ?? ""}`)],
  ["response", res => { if (res.status() >= 400) log.push(`${new Date().toISOString()} HTTP ${res.status()} ${res.request().method()} ${res.url()}`); }],
  ["framenavigated", frame => { if (frame === page.mainFrame()) log.push(`${new Date().toISOString()} navigation ${frame.url()}`); }],
]) page.on(event, fn);

try {
  const email = `workflow.${Date.now()}@example.com`;
  const password = "VizoraDemo!4826";
  log.push(`TEST_ACCOUNT ${email}`);
  await page.goto(`${baseURL}/login?mode=signup`, { waitUntil: "domcontentloaded", timeout: 20_000 });
  await page.getByLabel("Showroom name", { exact: true }).fill("Oak & Stone Interiors", { timeout: 15_000 });
  await page.getByLabel("Work email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const signupStart = performance.now();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/onboarding/, { timeout: 25_000 });
  await page.getByLabel(/Showroom \/ business name/).waitFor();
  log.push(`SIGNUP_TO_PROFILE_MS ${Math.round(performance.now() - signupStart)}`);
  stages.push("signup");
  if (quick) {
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.getByRole("button", { name: "Add a product", exact: true }).waitFor({ timeout: 20_000 });
  } else {
    await page.getByText("Logo and business details (optional)").click();
    await page.getByLabel("Business category").fill("Kitchen and bath showroom", { timeout: 15_000 });
    await page.getByLabel("City").fill("Bengaluru");
    const profileStart = performance.now();
    const profileResponsePromise = page.waitForResponse(response => response.url().endsWith("/api/onboarding") && response.request().method() === "PATCH");
    await page.getByRole("button", { name: "Save and continue" }).click();
    const profileResponse = await profileResponsePromise;
    log.push(`${new Date().toISOString()} PROFILE_API ${profileResponse.status()} ${JSON.stringify(await profileResponse.json().catch(() => null))}`);
    await page.waitForURL(/\/onboarding\?step=catalogue/, { timeout: 15_000 });
    await page.getByRole("button", { name: "Add a product", exact: true }).waitFor();
    log.push(`PROFILE_TO_CATALOGUE_MS ${Math.round(performance.now() - profileStart)}`);
    const body = await page.locator("body").innerText();
    log.push(`${new Date().toISOString()} FINAL_URL ${page.url()}`);
    log.push(`${new Date().toISOString()} FINAL_VISIBLE_STATE ${body.replace(/\s+/g, " ").slice(0, 1200)}`);
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      const persisted = await admin.from("vendors").select("business_name,city,business_category,onboarding").eq("email", email).single();
      log.push(`${new Date().toISOString()} PERSISTED_PROFILE ${JSON.stringify({ data: persisted.data, error: persisted.error?.message })}`);
      if (persisted.error || persisted.data?.onboarding?.steps?.profile?.status !== "completed" || persisted.data?.city !== "Bengaluru") throw new Error("Profile persistence verification failed.");
    }
    stages.push("profile-persistence");

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Bring your products into Vizora." }).waitFor({ timeout: 10_000 });
    stages.push("onboarding-refresh");
    if (mobile) await page.getByRole("button", { name: "Toggle workspace sidebar" }).click();
    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await page.waitForURL(/\/login/);
    await page.getByLabel("Work email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(/\/onboarding/);
    await page.getByRole("heading", { name: "Bring your products into Vizora." }).waitFor({ timeout: 10_000 });
    stages.push("logout-login-persistence");
  }

  // Manual product creation through the workspace UI.
  await page.getByRole("button", { name: "Add a product", exact: true }).click();
  await page.getByRole("dialog", { name: "Add product" }).waitFor({ timeout: 15_000 });
  const createProduct = async (name, sku, finish) => {
    const dialog = page.getByRole("dialog", { name: "Add product" });
    await dialog.getByLabel("Product name").fill(name);
    await dialog.getByLabel("SKU").fill(sku);
    await dialog.getByLabel("Material").fill("Oak veneer");
    await dialog.getByLabel("Finish").fill(finish);
    const wood = name.startsWith("Natural") ? "oak_veneer_01" : "black_oak_veneer";
    await dialog.locator('input[type="file"]').setInputFiles(join(process.cwd(), "public/materials", wood, "albedo.jpg"));
    const started = performance.now();
    await dialog.getByRole("button", { name: "Create product" }).click();
    await dialog.waitFor({ state: "hidden", timeout: 20_000 });
    log.push(`PHOTO_PRODUCT_MS ${wood} ${Math.round(performance.now() - started)}`);
  };
  await createProduct("Natural Oak Slab Door", `OAK-${Date.now()}-01`, "Natural matte");
  stages.push("manual-product-1");
  await page.getByRole("button", { name: "Add another product", exact: true }).click();
  await createProduct("Smoked Oak Slab Door", `OAK-${Date.now()}-02`, "Smoked matte");
  stages.push("manual-product-2");

  if (quick) {
    await page.getByLabel("Customer name (optional)").fill("Maya Sharma");
  } else {
    // Import a real PDF through the catalogue UI; the local catalogue worker consumes the queued job.
    await page.getByRole("link", { name: "Upload catalogue" }).click();
    await page.getByRole("dialog", { name: "Upload Catalogue" }).waitFor({ timeout: 20_000 });
    const upload = page.getByRole("dialog", { name: "Upload Catalogue" });
    await upload.getByLabel("Browse PDF files").setInputFiles(join(process.cwd(), "tmp/pdfs/vizora-catalog-sample.pdf"));
    await upload.getByRole("button", { name: "Continue" }).click();
    await upload.getByLabel("Manufacturer / brand").fill("Vizora Sample Supplier");
    await upload.getByLabel("Product category").fill("Cabinet finish");
    await upload.getByRole("button", { name: "Upload and process" }).click();
    await upload.getByText("Uploaded · Queued").waitFor({ timeout: 40_000 });
    await upload.getByRole("button", { name: "View uploads" }).click();
    stages.push("pdf-import-queued");
    await page.getByRole("heading", { name: "vizora-catalog-sample.pdf", exact: true }).waitFor({ timeout: 30_000 });
    stages.push("pdf-import-visible");

    // Complete the remaining real onboarding steps after active manual SKUs exist.
    await page.goto(`${baseURL}/onboarding?step=catalogue`);
    await page.getByRole("button", { name: "Continue to team setup" }).click();
    await page.getByRole("heading", { name: "Bring your team on board." }).waitFor();
    await page.getByRole("button", { name: "I’ll do this later" }).click();
    await page.getByRole("heading", { name: "See how Vizora works." }).waitFor();
    await page.getByRole("button", { name: "Skip demonstration" }).click();
    await page.getByRole("heading", { name: "Your showroom workspace is ready." }).waitFor();
    await page.getByRole("button", { name: "Open my dashboard" }).click();
    await page.waitForURL(/\/dashboard/);
    stages.push("onboarding-complete");

    // Create and publish a customer session using the manually created products.
    await page.goto(`${baseURL}/sessions/create`);
    await page.getByRole("heading", { name: "Create session" }).last().waitFor();
    await page.getByLabel("Project name").fill("Sharma Residence Kitchen");
    await page.getByLabel("Customer", { exact: true }).fill("Maya Sharma");
    await page.getByLabel("Customer email").fill("maya.sharma.customer@example.com");
    await page.getByLabel("Assigned salesperson").fill("Aarav Mehta");
    await page.getByRole("button", { name: "Add products" }).first().click();
    const picker = page.getByRole("region", { name: "Product results" });
    await picker.getByRole("button", { name: /Natural Oak Slab Door/ }).click();
    await picker.getByRole("button", { name: /Smoked Oak Slab Door/ }).click();
    await page.getByRole("button", { name: /Done · 2 selected/ }).click();
  }

  const createSessionResponse = page.waitForResponse(r => r.url().endsWith("/api/sessions") && r.request().method() === "POST");
  await page.getByRole("button", { name: quick ? "Create customer link (2)" : "Create and publish session" }).click();
  const sessionPayload = await (await createSessionResponse).json();
  const sessionId = sessionPayload.data.session.id;
  const sharedUrl = sessionPayload.data.url;
  await page.getByText(quick ? "Your customer link is ready" : "Session ready", { exact: true }).waitFor();
  if (quick) {
    const elapsed = Math.round(performance.now() - signupStart);
    log.push(`SIGNUP_TO_FIRST_LINK_MS ${elapsed} TARGET_MS 120000`);
    if (elapsed > 120000) log.push("First link exceeded two minutes.");
  }
  await page.getByRole("button", { name: "Copy link" }).click();
  log.push(`${new Date().toISOString()} CUSTOMER_LINK_READY`);
  stages.push("customer-session-published-and-shared");

  // Customer revisit in the same recording after removing owner cookies. No workspace login is present.
  await context.clearCookies();
  const anonymousSessions = await page.request.get(`${baseURL}/api/sessions`);
  if (anonymousSessions.status() !== 401) throw new Error(`Customer context was expected to be unauthenticated, got ${anonymousSessions.status()}.`);
  await page.goto(sharedUrl);
  await page.getByRole("button", { name: "Save to shortlist", exact: true }).waitFor({ timeout: 20_000 });
  for (const productName of ["Natural Oak Slab Door", "Smoked Oak Slab Door"]) {
    await page.getByRole("button", { name: `Preview ${productName}`, exact: true }).click();
    await page.getByRole("button", { name: "Add to compare" }).click();
    await page.getByRole("button", { name: "Added to compare" }).waitFor();
  }
  await page.getByRole("link", { name: "Compare" }).click();
  await page.getByRole("heading", { name: /Compare/ }).waitFor();
  await page.reload();
  await page.getByText("2 / 3 selected", { exact: true }).waitFor();
  for (const name of ["Natural Oak Slab Door", "Smoked Oak Slab Door"]) {
    const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await card.getByRole("button", { name: "Confirm this choice" }).click();
    await card.getByRole("button", { name: "Undo confirmation" }).waitFor();
  }
  await page.reload();
  await page.getByRole("button", { name: "Undo confirmation" }).nth(1).waitFor();
  await page.goto(`${sharedUrl}/shortlist`);
  await page.getByText("Natural Oak Slab Door", { exact: true }).first().waitFor();
  await page.getByText("Smoked Oak Slab Door", { exact: true }).first().waitFor();
  stages.push("anonymous-customer-compare-and-revisit");

  // Verify customer decisions were persisted by the public session APIs.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const events = await admin.from("session_events").select("event_type,product_id,metadata").eq("session_id", sessionId).eq("event_type", "product_decision");
    log.push(`${new Date().toISOString()} CUSTOMER_DECISIONS ${JSON.stringify({ data: events.data, error: events.error?.message })}`);
    if (events.error || (events.data ?? []).filter(event => event.metadata?.decision === "confirmed").length < 2) throw new Error("Customer confirmation events were not persisted.");
    stages.push("sales-outcome-customer-confirmed");
  }

  // Re-authenticate the showroom and create a real estimate from the customer session.
  await page.goto(`${baseURL}/login`);
  await page.getByLabel("Work email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  await page.goto(`${baseURL}/sessions?session=${sessionId}`);
  await page.getByRole("tab", { name: "Estimates" }).click();
  await page.getByRole("button", { name: "Create Estimate" }).click();
  await page.getByRole("heading", { name: /Estimate EST-/ }).waitFor({ timeout: 20_000 });
  const prices = await page.getByLabel(/^Unit price for line /).all();
  if (!prices.length) throw new Error("The estimate did not include confirmed customer products.");
  for (let index = 0; index < prices.length; index++) await prices[index].fill(index === 0 ? "1850" : "2100");
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await page.getByText("All changes saved").waitFor({ timeout: 20_000 });
  await page.getByRole("button", { name: "Generate PDF" }).click();
  await page.getByRole("link", { name: /Download PDF for saved version/ }).waitFor({ timeout: 30_000 });
  stages.push("estimate-created");
  log.push(`${new Date().toISOString()} OUTCOME_BLOCKED The customer confirmed two products and the showroom generated a priced estimate PDF, but the app has no customer quote acceptance flow or supported action to mark the estimate Accepted. A won sale cannot be claimed.`);
  stages.push("sales-acceptance-not-supported");
} catch (error) {
  log.push(`${new Date().toISOString()} WORKFLOW_ERROR ${error.stack ?? error}`);
  log.push(`${new Date().toISOString()} COMPLETED_STAGES ${stages.join(",")}`);
  if (!page.isClosed()) log.push(`${new Date().toISOString()} FAILURE_PAGE ${page.url()} ${(await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 1800)}`);
  await page.waitForTimeout(500);
} finally {
  const recording = page.video();
  await context.tracing.stop({ path: join(output, traceName) }).catch(() => {});
  await context.close();
  await browser.close();
  await writeFile(join(output, logName), `${log.join("\n")}\n`);
  if (recording) {
    const { copyFile } = await import("node:fs/promises");
    await copyFile(await recording.path(), join(output, videoName));
  }
}
