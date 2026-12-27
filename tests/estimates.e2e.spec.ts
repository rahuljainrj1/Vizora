import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { newOnboarding } from "../lib/onboarding/model";
import { responsiveProfiles } from "./responsive-profiles";
import { signIn } from "./browser-sign-in";
import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const password = "Estimate-fixture-Password123!";
const url = process.env.ESTIMATE_TEST_SUPABASE_URL;
const anon = process.env.ESTIMATE_TEST_SUPABASE_ANON_KEY;
const service = process.env.ESTIMATE_TEST_SUPABASE_SERVICE_ROLE_KEY;

type Result<T> = { data: T; error: { message: string } | null };
function checked<T>({ data, error }: Result<T>): NonNullable<T> {
  if (error) throw new Error(error.message);
  if (data == null) throw new Error("Missing fixture data.");
  return data;
}

async function login(page: Page, email: string, next = "/sessions") {
  await signIn(page, email, password, next);
}

const fixture = test.extend<{
  showroom: {
    owner: string; other: string; vendorId: string; sessionId: string; emptyId: string;
    cabinet: string; top: string; extra: string; olive: string;
    admin: SupabaseClient;
    assets: { bucket: string; path: string }[];
  };
}>({
  showroom: async ({}, run) => {
    if (!url || !anon || !service || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
      throw new Error("Configure ESTIMATE_TEST_SUPABASE_URL, ESTIMATE_TEST_SUPABASE_ANON_KEY and ESTIMATE_TEST_SUPABASE_SERVICE_ROLE_KEY for a disposable local Supabase stack.");
    }
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const users: string[] = [];
    const assets: { bucket: string; path: string }[] = [];
    async function createUser(name: string) {
      const email = `${name}-${crypto.randomUUID()}@vizora.test`;
      const { data: { user }, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      if (!user) throw new Error("Missing test user.");
      users.push(user.id);
      const vendor = checked(await admin.from("vendors").insert({
        owner_user_id: user.id, business_name: name,
      }).select("id").single());
      return { email, vendor: vendor.id as string };
    }
    try {
      const owner = await createUser("estimate-owner");
      const other = await createUser("other-estimate-showroom");
      const vendorId = owner.vendor;
      const sessionId = crypto.randomUUID();
      const emptyId = crypto.randomUUID();
      const cabinet = crypto.randomUUID();
      const top = crypto.randomUUID();
      const extra = crypto.randomUUID();
      const olive = crypto.randomUUID();
      const sessions = await admin.from("sessions").insert([
        { id: sessionId, vendor_id: vendorId, title: "Kitchen visit", customer_name: "Mira Shah", share_token: crypto.randomUUID() },
        { id: emptyId, vendor_id: vendorId, title: "Empty shortlist", share_token: crypto.randomUUID() },
      ]).select("id");
      checked(sessions);
      checked(await admin.from("products").insert([
        { id: cabinet, vendor_id: vendorId, name: "Cabinet", sku: "CAB-BASE", description: "Original cabinet description" },
        { id: top, vendor_id: vendorId, name: "Quartz Countertop", sku: "QTZ-201" },
        { id: extra, vendor_id: vendorId, name: "Brass Pull", sku: "HW-301" },
      ]).select("id"));
      checked(await admin.from("product_options").insert([
        { id: olive, product_id: cabinet, vendor_id: vendorId, label: "Olive", sort_order: 0 },
        { id: crypto.randomUUID(), product_id: cabinet, vendor_id: vendorId, label: "Walnut", sku: "CAB-202", sort_order: 1 },
      ]).select("id"));
      checked(await admin.from("session_products").insert([cabinet, top, extra].map((product_id, sort_order) =>
        ({ vendor_id: vendorId, session_id: sessionId, product_id, sort_order }))).select("product_id"));
      checked(await admin.from("session_events").insert([
        ...[cabinet, top].map((product_id) =>
          ({ vendor_id: vendorId, session_id: sessionId, product_id, event_type: "product_shortlisted", metadata: { selected: true } })),
        ...[cabinet, top].map((product_id) =>
          ({ vendor_id: vendorId, session_id: sessionId, product_id, event_type: "product_decision", metadata: { decision: "confirmed" } })),
        { vendor_id: vendorId, session_id: sessionId, product_id: cabinet, event_type: "note_added", metadata: { note: "Can installation happen in June?" } },
      ]).select("id"));
      await run({ owner: owner.email, other: other.email, vendorId, sessionId, emptyId, cabinet, top, extra, olive, admin, assets });
    } finally {
      const vendors = assets.length ? checked(await admin.from("vendors").select("id").in("owner_user_id", users)) : [];
      if (vendors.length) {
        const documents = checked(await admin.from("estimate_documents").select("storage_path")
          .in("vendor_id", vendors.map(({ id }) => id)));
        if (documents.length) checked(await admin.storage.from("estimate-documents").remove(documents.map(({ storage_path }) => storage_path)));
      }
      for (const { bucket, path } of assets) checked(await admin.storage.from(bucket).remove([path]));
      for (const id of users) {
        checked(await admin.from("vendors").delete().eq("owner_user_id", id).select("id"));
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) throw new Error(error.message);
      }
    }
  },
});

fixture("prices the shortlist, recovers a failed save, and preserves selections and snapshots", async ({ page, browser, baseURL, showroom }) => {
  const sessionPath = `/sessions?session=${showroom.sessionId}`;
  const api = `/api/sessions/${showroom.sessionId}/estimates`;
  await login(page, showroom.owner, sessionPath);
  await page.getByRole("tab", { name: "Customer", exact: true }).click();
  const original = page.getByRole("region", { name: "Customer selections" });
  await expect(original.getByText("Cabinet")).toBeVisible();
  await expect(original.getByText("Quartz Countertop")).toBeVisible();

  const creation = page.waitForResponse((response) => response.url().endsWith(api) && response.request().method() === "POST");
  await page.getByRole("tab", { name: "Estimates", exact: true }).click();
  await page.getByRole("button", { name: "Create Estimate", exact: true }).click();
  const created = await creation;
  expect(created.ok()).toBeTruthy();
  const { data } = await created.json();
  const estimateApi = `${api}/${data.id}`;
  const estimatePath = estimateApi.slice(4);
  await expect(page).toHaveURL(new RegExp(estimatePath + "$"));
  const table = page.getByRole("table");
  await expect(table.getByText("Cabinet", { exact: true })).toBeVisible();
  await expect(table.getByText("Quartz Countertop", { exact: true })).toBeVisible();
  await expect(table.getByText("Brass Pull", { exact: true })).toHaveCount(0);
  await page.getByText(/^Notes and assumptions/).click();
  await expect(page.getByText("Can installation happen in June?")).toBeVisible();

  const duplicate = await Promise.all([1, 1].map((revision) => page.request.post(api, { data: { revision } })));
  for (const response of duplicate) expect((await response.json()).data.id).toBe(data.id);
  expect((await (await page.request.get(api)).json()).data).toHaveLength(1);

  const total = page.getByTestId("estimate-total");
  await expect(total).toHaveText("—");
  await expect(page.getByLabel("Unit price for line 1")).toBeDisabled();
  await page.getByRole("combobox", { name: "Finish for line 1" }).click();
  await page.getByRole("option", { name: "Olive", exact: true }).click();
  await expect(page.getByLabel("Unit price for line 1")).toBeDisabled();
  await page.getByLabel("SKU for line 1").fill("CAB-101");
  await page.getByLabel("Quantity for line 1").fill("14.5");
  await page.getByRole("combobox", { name: "Unit for line 1", exact: true }).click();
  await page.getByRole("option", { name: "Running foot", exact: true }).click();
  await page.getByLabel("Unit price for line 1").fill("42");
  await page.getByRole("button", { name: "Details for line 1" }).click();
  await page.getByLabel("Notes for line 1").fill("Cut to measure");
  await expect(total).toHaveText("—");
  await page.getByLabel("Quantity for line 2").fill("32");
  await page.getByLabel("Unit price for line 2").fill("58");
  await page.getByRole("button", { name: "Add charge" }).click();
  await page.getByRole("menuitem", { name: "Add Installation" }).click();
  await page.getByLabel("Unit price for line 3").fill("100");
  await page.getByText("Discount and tax", { exact: true }).click();
  await page.getByLabel("Discount (%)", { exact: true }).fill("10");
  await page.getByLabel("Tax rate (%)", { exact: true }).fill("5");
  await expect(total).toHaveText("INR 2423.93");

  await page.getByLabel("Quantity for line 1").fill("-1");
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "non-negative" })).toBeVisible();
  await page.getByLabel("Quantity for line 1").fill("14.5");

  const initial = (await (await page.request.get(estimateApi)).json()).data;
  const invalid = await page.request.put(estimateApi, {
    data: { ...initial.worksheet, version: initial.version, saveId: crypto.randomUUID(),
      pricing: { ...initial.worksheet.pricing, taxRate: "101" } },
  });
  expect(invalid.status()).toBe(422);

  await page.route(estimateApi, (route) => route.request().method() === "PUT" ? route.abort("failed") : route.continue(), { times: 1 });
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Save failed" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Quantity for line 1")).toHaveValue("14.5");
  await expect(total).toHaveText("INR 2423.93");

  // The server commits, but the browser loses the response. Retry the same save.
  await page.route(estimateApi, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    expect((await route.fetch()).ok()).toBeTruthy();
    await route.abort("failed");
  }, { times: 1 });
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Save failed" })).toBeVisible();
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  const persisted = (await (await page.request.get(estimateApi)).json()).data;
  expect(persisted.version).toBe(initial.version + 1);
  expect(persisted.totals.grandTotal).toBe("2423.93");
  const stale = await page.request.put(estimateApi, {
    data: { ...initial.worksheet, version: initial.version, saveId: crypto.randomUUID() },
  });
  expect(stale.status()).toBe(409);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Finish for line 1" })).toHaveText("Olive");
  await expect(page.getByLabel("SKU for line 1")).toHaveValue("CAB-101");
  await page.getByRole("button", { name: "Details for line 1" }).click();
  await expect(page.getByLabel("Notes for line 1")).toHaveValue("Cut to measure");
  await expect(page.getByRole("combobox", { name: "Unit for line 1", exact: true })).toHaveText("Running foot");
  await expect(page.getByLabel("Charge name for line 3")).toHaveValue("Installation");
  await page.getByText("Discount and tax", { exact: true }).click();
  await expect(page.getByLabel("Discount (%)", { exact: true })).toHaveValue("10");
  await expect(page.getByLabel("Tax rate (%)", { exact: true })).toHaveValue("5");
  await expect(total).toHaveText("INR 2423.93");

  await page.getByLabel("Quantity for line 1").fill("10");
  await expect(total).toHaveText("INR 2245.32");
  await page.getByRole("button", { name: "Details for line 2" }).click();
  await page.getByLabel("Remove line 2").click();
  await expect(total).toHaveText("INR 491.40");
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.getByRole("link", { name: "Back to customer session" }).click();
  await page.getByRole("tab", { name: "Customer", exact: true }).click();
  await expect(original.getByText("Quartz Countertop")).toBeVisible();

  checked(await showroom.admin.from("products").update({
    name: "Renamed Cabinet", sku: "CAB-NEW", description: "New description",
  }).eq("id", showroom.cabinet).select("id"));
  checked(await showroom.admin.from("product_options").update({ label: "New Olive", sku: "NEW-OLIVE" })
    .eq("id", showroom.olive).select("id"));
  await page.getByRole("tab", { name: "Estimates", exact: true }).click();
  await page.getByRole("link", { name: "Open Latest Estimate" }).click();
  await expect(table.getByText("Cabinet", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Details for line 1" }).click();
  await expect(table.getByText("Original cabinet description")).toBeVisible();
  await expect(page.getByLabel("SKU for line 1")).toHaveValue("CAB-101");
  await expect(page.getByRole("combobox", { name: "Finish for line 1" })).toHaveText("Olive");

  const other = await browser.newPage({ baseURL });
  try {
    await login(other, showroom.other);
    expect((await other.request.get(estimateApi)).status()).toBe(404);
    expect((await other.request.put(estimateApi, {
      data: { ...persisted.worksheet, version: persisted.version, saveId: crypto.randomUUID() },
    })).status()).toBe(404);
    expect((await other.request.post(api, { data: { revision: 2 } })).status()).toBe(404);
    await other.goto(estimatePath);
    await expect(other.getByText("This page could not be found.")).toBeVisible();
  } finally {
    await other.close();
  }
});

fixture("opens an empty draft, adds library products, reconciles a later selection and creates a new revision", async ({ page, showroom }) => {
  await login(page, showroom.owner, `/sessions?session=${showroom.emptyId}`);
  await page.getByRole("tab", { name: "Estimates", exact: true }).click();
  await page.getByRole("button", { name: "Create Estimate", exact: true }).click();
  await expect(page.getByText("Add a product or charge to start this estimate.", { exact: true })).toBeVisible();
  await expect(page.getByTestId("estimate-total")).toHaveText("—");
  const first = page.url();
  await page.setViewportSize({ width: 900, height: 1000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(900);

  await page.getByLabel("Find a product in your library").fill("HW-301");
  await page.getByRole("button", { name: /Add Brass Pull/ }).click();
  await page.getByRole("button", { name: "Add charge" }).click();
  await page.getByRole("menuitem", { name: "Add Delivery" }).click();
  await page.getByRole("button", { name: "Details for line 2" }).click();
  await page.getByLabel("Move line 2 up").click();
  await expect(page.getByLabel("Charge name for line 1")).toHaveValue("Delivery");

  checked(await showroom.admin.from("session_products").insert({
    vendor_id: showroom.vendorId, session_id: showroom.emptyId, product_id: showroom.top,
  }).select("product_id"));
  checked(await showroom.admin.from("session_events").insert({
    vendor_id: showroom.vendorId, session_id: showroom.emptyId, product_id: showroom.top,
    event_type: "product_shortlisted", metadata: { selected: true },
  }).select("id"));
  checked(await showroom.admin.from("session_events").insert({
    vendor_id: showroom.vendorId, session_id: showroom.emptyId, product_id: showroom.top,
    event_type: "product_decision", metadata: { decision: "confirmed" },
  }).select("id"));
  await expect(page.getByRole("button", { name: "Review estimate changes" })).toBeDisabled();
  await page.context().clearCookies();
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("link", { name: "Sign in to resume this estimate" })).toBeVisible();
  await login(page, showroom.owner, new URL(first).pathname);
  await expect(page.getByRole("table").getByText("Quartz Countertop")).toHaveCount(0);
  await expect(page.getByLabel("Charge name for line 1")).toHaveValue("Delivery");
  await page.getByRole("button", { name: "Save Estimate" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.getByRole("button", { name: "Review estimate changes" }).click();
  const quartz = page.getByRole("article", { name: "Quartz Countertop" });
  await expect(quartz.getByText("New selection")).toBeVisible();
  await quartz.getByRole("button", { name: "Add or replace" }).click();
  await quartz.getByLabel("Unit price").fill("90");
  await quartz.getByRole("button", { name: "Stage addition" }).click();
  await page.getByRole("button", { name: "Apply estimate changes" }).click();
  await expect(page.getByRole("table").getByText("Quartz Countertop")).toBeVisible();
  await page.getByRole("link", { name: "Back to customer session" }).click();
  await page.getByRole("tab", { name: "Estimates", exact: true }).click();
  await page.getByRole("button", { name: "Create New Draft" }).click();
  await expect(page.getByText(/Revision 2 · Created/)).toBeVisible();
  expect(page.url()).not.toBe(first);
  await expect(page.getByRole("table").getByText("Quartz Countertop")).toBeVisible();
  await expect(page.getByRole("table").getByText("Brass Pull")).toHaveCount(0);
  const second = page.url();
  await page.getByRole("link", { name: "Back to customer session" }).click();
  await expect(page.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Overview" }).getByText("Shortlisted", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Customer selections" })).toHaveCount(0);
  const sessionUrl = page.url();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("tab", { name: "Customer", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Customer details" })).toBeVisible();
  await page.getByRole("tab", { name: "Recent Activity" }).click();
  await expect(page.getByText("Estimate revision created", { exact: true })).toBeVisible();
  await expect(page.getByText("Estimate updated", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(sessionUrl);
  await page.getByRole("tab", { name: "Estimates", exact: true }).click();
  const revisions = page.getByRole("list").filter({ has: page.getByRole("link", { name: /EST-.*Revision 1/ }) });
  await expect(revisions.getByRole("link", { name: /Latest.*Revision 2/ })).toHaveAttribute("href", new URL(second).pathname);
  await revisions.getByRole("link", { name: /EST-.*Revision 1/ }).click();
  await expect(page).toHaveURL(first);
});

fixture("reconciles a customer conversation, preserving pricing, notes, and previous lines", async ({ page, browser, baseURL, showroom }) => {
  const newProduct = crypto.randomUUID();
  const staleProduct = crypto.randomUUID();
  const categoryId = crypto.randomUUID();
  checked(await showroom.admin.from("categories").insert({
    id: categoryId, vendor_id: showroom.vendorId, name: "Kitchen finishes", slug: "kitchen-finishes",
  }).select("id"));
  checked(await showroom.admin.from("products").insert([
    { id: newProduct, vendor_id: showroom.vendorId, name: "Oak Panel", sku: "OAK-201", category_id: categoryId },
    { id: staleProduct, vendor_id: showroom.vendorId, name: "Old Sample", sku: "SAMPLE-1", category_id: categoryId },
  ]).select("id"));

  await login(page, showroom.owner, "/sessions/create");
  await page.getByLabel("Project name").fill("Reconciliation visit");
  for (const product of ["Cabinet", "Quartz Countertop", "Brass Pull", "Oak Panel"]) {
    await page.getByRole("button", { name: new RegExp(product) }).click();
  }
  const sessionCreated = page.waitForResponse((response) =>
    response.url().endsWith("/api/sessions") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Generate session" }).click();
  const sessionResponse = await sessionCreated;
  expect(sessionResponse.ok()).toBeTruthy();
  const { data: { session } } = await sessionResponse.json();
  const sessionPath = `/sessions?session=${session.id}`;

  const customer = await browser.newPage({ baseURL });
  try {
    const publicPath = `/session/${session.share_token}`;
    await customer.goto(publicPath);
    const card = (name: string) => customer.locator("article").filter({ has: customer.getByRole("heading", { name, exact: true }) });
    async function shortlist(name: string) {
      await card(name).getByRole("button", { name: "Save", exact: true }).click();
      await expect(customer.getByLabel(`Decision for ${name}`)).toBeEnabled();
    }
    async function decide(name: string, decision: string) {
      const select = customer.getByLabel(`Decision for ${name}`);
      await select.selectOption(decision);
      await expect(select).toHaveValue(decision);
      await expect(select).toBeEnabled();
    }
    await shortlist("Cabinet");
    await shortlist("Quartz Countertop");
    await shortlist("Brass Pull");
    await decide("Cabinet", "confirmed");
    await decide("Quartz Countertop", "alternative");
    await decide("Brass Pull", "undecided");
    await card("Brass Pull").getByText(/Details and notes/).click();
    await card("Brass Pull").getByPlaceholder("Add note").fill("Will the brass match the tap?");
    await card("Brass Pull").getByRole("button", { name: "Add note" }).click();
    await expect(card("Brass Pull").getByText("Will the brass match the tap?")).toBeVisible();

    await page.goto(sessionPath);
    await page.getByRole("tab", { name: "Customer", exact: true }).click();
    const summary = page.getByRole("region", { name: "Customer selections" });
    await expect(summary.getByRole("heading", { name: "Kitchen finishes" })).toBeVisible();
    const confirmed = summary.getByRole("button", { name: "Confirmed", exact: true });
    await confirmed.click();
    await expect(confirmed).toHaveAttribute("aria-pressed", "true");
    await expect(summary.getByText("Cabinet")).toBeVisible();
    await expect(summary.getByText("Quartz Countertop")).toHaveCount(0);
    await summary.getByRole("button", { name: "Alternatives", exact: true }).click();
    await expect(summary.getByText("Quartz Countertop")).toBeVisible();
    await summary.getByRole("button", { name: "Undecided", exact: true }).click();
    const brass = summary.getByRole("listitem").filter({ hasText: "Brass Pull" });
    await expect(brass.getByText("Will the brass match the tap?")).toBeVisible();
    await brass.getByText("Edit sales notes").click();
    await brass.getByLabel("Internal salesperson note for Brass Pull").fill("Private discount discussion");
    await brass.getByLabel("Unresolved question for Brass Pull").fill("Verify finish with the showroom.");
    await brass.getByRole("button", { name: "Save sales notes" }).click();
    await expect(brass.getByText("Private discount discussion", { exact: false })).toBeVisible();

    await page.getByRole("tab", { name: "Estimates", exact: true }).click();
    await page.getByRole("button", { name: "Create Estimate", exact: true }).click();
    const table = page.getByRole("table");
    await expect(table.getByText("Cabinet", { exact: true })).toBeVisible();
    await expect(table.getByText("Quartz Countertop")).toHaveCount(0);
    await expect(table.getByText("Brass Pull")).toHaveCount(0);
    await page.getByRole("combobox", { name: "Finish for line 1" }).click();
    await page.getByRole("option", { name: "Base product", exact: true }).click();
    await page.getByLabel("Unit price for line 1").fill("200");
    await page.getByLabel("Find a product in your library").fill("SAMPLE-1");
    await page.getByRole("button", { name: /Add Old Sample/ }).click();
    await page.getByLabel("Unit price for line 2").fill("50");
    await page.getByRole("button", { name: "Save Estimate" }).click();
    await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 250.00");

    await shortlist("Oak Panel");
    await decide("Oak Panel", "confirmed");
    await decide("Quartz Countertop", "confirmed");
    await card("Cabinet").getByRole("button", { name: "Saved", exact: true }).click();
    await expect(card("Cabinet").getByRole("button", { name: "Save", exact: true })).toBeVisible();
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 250.00");

    const estimateUrl = new URL(page.url()).pathname;
    await page.getByRole("button", { name: "Review estimate changes" }).click();
    const review = page.getByRole("region", { name: "Review estimate changes" });
    const item = (name: string) => review.getByRole("article", { name });
    await expect(item("Cabinet").getByText("Removed selection")).toBeVisible();
    await expect(item("Cabinet").getByText("Stale estimate item")).toBeVisible();
    await expect(item("Quartz Countertop").getByText("Changed decision · Alternative → Confirmed")).toBeVisible();
    await expect(item("Quartz Countertop").getByText("Missing estimate item")).toBeVisible();
    await expect(item("Oak Panel").getByText("New selection")).toBeVisible();
    await expect(item("Brass Pull").getByText("Unresolved decision")).toBeVisible();
    await expect(item("Brass Pull").getByText("Verify finish with the showroom.", { exact: false })).toBeVisible();

    await page.setViewportSize({ width: 900, height: 1000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(900);
    await item("Quartz Countertop").getByRole("button", { name: "Add or replace" }).click();
    await item("Quartz Countertop").getByRole("combobox", { name: "Replace estimate item" }).click();
    await page.getByRole("option", { name: "Cabinet · CAB-BASE", exact: true }).click();
    await expect(item("Quartz Countertop").getByLabel("Unit price")).toHaveValue("");
    await item("Quartz Countertop").getByLabel("Unit price").fill("125");
    await item("Quartz Countertop").getByRole("button", { name: "Stage replacement" }).click();

    await item("Oak Panel").getByRole("button", { name: "Add or replace" }).click();
    await item("Oak Panel").getByLabel("Unit price").fill("30");
    await item("Oak Panel").getByRole("button", { name: "Stage addition" }).click();
    await item("Old Sample").getByRole("button", { name: "Remove stale item" }).click();
    await item("Brass Pull").getByRole("button", { name: "Exclude from this estimate" }).click();
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 250.00");
    const committed = page.waitForResponse((response) =>
      response.url().endsWith("/reconcile") && response.request().method() === "POST");
    await review.getByRole("button", { name: "Apply estimate changes" }).click();
    const applied = await committed;
    expect(applied.ok()).toBeTruthy();
    const post = applied.request().postDataJSON();
    const persisted = (await applied.json()).data;
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 155.00");
    await expect(item("Brass Pull").getByText("Excluded from this estimate")).toBeVisible();

    const audit = checked(await showroom.admin.from("estimate_reconciliations")
      .select("before_lines,after_lines,estimate_version").eq("estimate_id", persisted.id).single());
    expect(audit.before_lines.map((line: { productId: string }) => line.productId)).toEqual([showroom.cabinet, staleProduct]);
    expect(audit.after_lines.map((line: { productId: string }) => line.productId)).toEqual([showroom.top, newProduct]);

    await page.reload();
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 155.00");
    await page.getByRole("button", { name: "Review estimate changes" }).click();
    await review.getByText("Reconciliation history", { exact: true }).click();
    await expect(review.getByText(/Replaced Cabinet with Quartz Countertop/)).toBeVisible();
    await page.getByRole("link", { name: "Back to customer session" }).click();
    await page.getByRole("tab", { name: "Customer", exact: true }).click();
    await summary.getByRole("button", { name: "Included in estimate", exact: true }).click();
    await expect(summary.getByText("Quartz Countertop")).toBeVisible();
    await expect(summary.getByText("Oak Panel")).toBeVisible();
    await expect(summary.getByText("Brass Pull")).toHaveCount(0);
    await summary.getByRole("button", { name: "Not included in estimate", exact: true }).click();
    await expect(summary.locator("p").filter({ hasText: "Internal salesperson note · Private discount discussion" })).toBeVisible();
    const customerEvents = checked(await showroom.admin.from("session_events").select("event_type,metadata")
      .eq("session_id", session.id).in("event_type", ["product_shortlisted", "product_decision", "note_added"]));
    expect(customerEvents.filter(({ event_type }) => event_type === "note_added")).toHaveLength(1);
    expect(customerEvents.filter(({ event_type }) => event_type === "product_shortlisted")).toHaveLength(5);
    expect(customerEvents.filter(({ event_type }) => event_type === "product_decision")).toHaveLength(5);

    await customer.reload();
    await expect(customer.getByLabel("Decision for Quartz Countertop")).toHaveValue("confirmed");
    await expect(customer.getByLabel("Decision for Brass Pull")).toHaveValue("undecided");
    await expect(customer.getByText("Private discount discussion", { exact: false })).toHaveCount(0);
    await expect(customer.getByText("Verify finish with the showroom.", { exact: false })).toHaveCount(0);
    const publicResponse = await customer.request.get(publicPath);
    expect(await publicResponse.text()).not.toMatch(/Private discount discussion|Verify finish with the showroom/);

    await decide("Quartz Countertop", "alternative");
    await page.goto(estimateUrl);
    await page.getByRole("button", { name: "Review estimate changes" }).click();
    await expect(item("Quartz Countertop").getByText("Changed decision · Confirmed → Alternative")).toBeVisible();
    await item("Quartz Countertop").getByRole("button", { name: "Keep in estimate" }).click();
    await review.getByRole("button", { name: "Apply estimate changes" }).click();
    await expect(review.getByRole("status")).toHaveText("Estimate changes applied.");
    await review.getByText("Reconciliation history", { exact: true }).click();
    await expect(review.getByText(/Kept Quartz Countertop/)).toBeVisible();
    await expect(page.getByTestId("estimate-total")).toHaveText("INR 155.00");

    const other = await browser.newPage({ baseURL });
    try {
      await login(other, showroom.other);
      expect((await other.request.get(`/api${estimateUrl}/reconcile`)).status()).toBe(404);
      expect((await other.request.post(`/api${estimateUrl}/reconcile`, { data: post })).status()).toBe(404);
      expect((await other.request.get(`/api/sessions/${session.id}/selections`)).status()).toBe(404);
    } finally {
      await other.close();
    }
  } finally {
    await customer.close();
  }
});

fixture("rejects invalid and stale reconciliation requests and applies concurrent retries once", async ({ page, showroom }) => {
  const { admin, vendorId, emptyId: sessionId, cabinet, top, olive, extra } = showroom;
  await login(page, showroom.owner, `/sessions?session=${sessionId}`);
  const endpoint = `/api/sessions/${sessionId}/estimates`;
  const created = await page.request.post(endpoint, { data: { revision: 1 } });
  expect(created.ok()).toBeTruthy();
  const { data: { id: estimateId } } = await created.json();
  const estimateApi = `${endpoint}/${estimateId}`;
  const reconcileApi = `${estimateApi}/reconcile`;
  const add = (productId: string, variantId = "base", unitPrice = "12.50") =>
    ({ type: "add", productId, variantId, enteredSku: "", unitPrice });
  const current = async () => (await (await page.request.get(estimateApi)).json()).data;
  const latestReview = async () => {
    const response = await page.request.get(reconcileApi);
    expect(response.ok()).toBeTruthy();
    return (await response.json()).data;
  };

  checked(await admin.from("session_products").insert([cabinet, top, extra].map((product_id) => ({
    vendor_id: vendorId, session_id: sessionId, product_id,
  }))).select("product_id"));
  checked(await admin.from("session_events").insert([cabinet, top].flatMap((product_id) => [
    { vendor_id: vendorId, session_id: sessionId, product_id, event_type: "product_shortlisted", metadata: { selected: true } },
    { vendor_id: vendorId, session_id: sessionId, product_id, event_type: "product_decision", metadata: { decision: "confirmed" } },
  ])).select("id"));

  const initial = await latestReview();
  const request = (actions: object[], review = initial) => ({
    requestId: crypto.randomUUID(), version: review.estimate.version, selectionVersion: review.selectionVersion, actions,
  });
  const missingPrice = await page.request.post(reconcileApi, {
    data: request([add(top), add(cabinet, "base", "")]),
  });
  expect(missingPrice.status()).toBe(422);
  const missingSku = await page.request.post(reconcileApi, { data: request([add(cabinet, olive)]) });
  expect(missingSku.status()).toBe(422);

  checked(await admin.from("product_options").delete().eq("id", olive).select("id"));
  const missingVariant = await page.request.post(reconcileApi, { data: request([add(cabinet, olive)]) });
  expect(missingVariant.status()).toBe(422);
  expect((await current()).version).toBe(initial.estimate.version);
  expect((await current()).worksheet.lines).toEqual([]);
  expect((await latestReview()).history).toEqual([]);

  const badTransaction = await admin.rpc("reconcile_estimate", {
    p_vendor: vendorId, p_session: sessionId, p_estimate: estimateId,
    p_version: initial.estimate.version, p_selection_version: initial.selectionVersion,
    p_request_id: crypto.randomUUID(), p_request: {}, p_worksheet: { lines: 123 }, p_totals: {}, p_resolutions: {},
  });
  expect(badTransaction.error?.code).toBe("23514");
  expect((await current()).worksheet.lines).toEqual([]);
  expect((await latestReview()).history).toEqual([]);

  await page.goto(estimateApi.slice(4));
  await page.getByRole("button", { name: "Review estimate changes" }).click();
  const review = page.getByRole("region", { name: "Review estimate changes" });
  const quartz = review.getByRole("article", { name: "Quartz Countertop" });
  await quartz.getByRole("button", { name: "Add or replace" }).click();
  await quartz.getByLabel("Unit price").fill("12.50");
  await quartz.getByRole("button", { name: "Stage addition" }).click();
  checked(await admin.from("session_events").insert({
    vendor_id: vendorId, session_id: sessionId, product_id: extra,
    event_type: "product_shortlisted", metadata: { selected: true },
  }).select("id"));
  await review.getByRole("button", { name: "Apply estimate changes" }).click();
  await expect(review.getByRole("alert")).toContainText("Selections or estimate changed");
  await expect(page.getByRole("table").getByText("Quartz Countertop")).toHaveCount(0);
  await review.getByRole("button", { name: "Reload review" }).click();
  await expect(review.getByRole("article", { name: "Brass Pull" }).getByText("New selection")).toBeVisible();

  const beforeRetry = await latestReview();
  const retry = request([add(top)], beforeRetry);
  const repeated = await Promise.all([retry, retry].map((data) => page.request.post(reconcileApi, { data })));
  expect(repeated.map((response) => response.status())).toEqual([200, 200]);
  expect((await current()).worksheet.lines.map(({ productId }: { productId: string }) => productId)).toEqual([top]);
  expect((await current()).version).toBe(beforeRetry.estimate.version + 1);

  const beforeRace = await latestReview();
  const original = beforeRace.estimate;
  const lineId = original.worksheet.lines[0].id;
  const keep = request([{ type: "keep", productId: top, lineId }], beforeRace);
  const race = await Promise.all([
    page.request.post(reconcileApi, { data: keep }),
    page.request.put(estimateApi, { data: {
      ...original.worksheet, version: original.version, saveId: crypto.randomUUID(),
      lines: original.worksheet.lines.map((line: object) => ({ ...line, unitPrice: "17" })),
    } }),
  ]);
  expect(race.map((response) => response.status()).sort()).toEqual([200, 409]);

  const saved = await current();
  expect(saved.version).toBe(original.version + 1);
  expect(saved.worksheet.lines).toHaveLength(1);
  expect(saved.totals.grandTotal).toBe(race[0].ok() ? "12.50" : "17.00");
  const replay = await page.request.post(reconcileApi, { data: retry });
  expect(replay.ok()).toBeTruthy();
  expect((await replay.json()).data.version).toBe(saved.version);
  expect((await page.request.post(reconcileApi, { data: { ...retry, actions: [add(cabinet)] } })).status()).toBe(409);
  expect((await latestReview()).history).toHaveLength(race[0].ok() ? 2 : 1);
});

fixture("downloads immutable customer PDFs, blocks incomplete pricing, and isolates documents by showroom",
  async ({ page, browser, baseURL, showroom }, testInfo) => {
    test.slow();
    const { admin, vendorId, sessionId, cabinet, assets } = showroom;
    const productName = "Café & Co. — Crème Oak";
    const description = "The cabinet specification includes solid timber and a soft-close hinge. ".repeat(260) +
      "End of the long cabinet specification.";
    checked(await admin.from("vendors").update({
      address: "24 Market Road", email: "sales@showroom.test", phone: "+91 222 111 4444",
    }).eq("id", vendorId).select("id"));
    checked(await admin.from("products").update({
      name: productName, description, material_type: "Oak", finish_color: "Satin finish", catalogue_attributes: { colour: "Honey oak" },
    }).eq("id", cabinet).select("id"));
    const png = await sharp({
      create: { width: 80, height: 45, channels: 3, background: "#6b513e" },
    }).png().toBuffer();
    const productPath = `${vendorId}/estimate-pdf-product.png`;
    checked(await admin.storage.from("product-images").upload(productPath, png, { contentType: "image/png" }));
    assets.push({ bucket: "product-images", path: productPath });
    checked(await admin.from("product_images").insert({
      vendor_id: vendorId, product_id: cabinet, storage_path: productPath, public_url: "",
      is_primary: true,
    }).select("id"));

    const api = `/api/sessions/${sessionId}/estimates`;
    await login(page, showroom.owner, `/sessions?session=${sessionId}`);
    const creation = page.waitForResponse((response) => response.url().endsWith(api) && response.request().method() === "POST");
    await page.getByRole("tab", { name: "Estimates", exact: true }).click();
    await page.getByRole("button", { name: "Create Estimate", exact: true }).click();
    const estimate = (await (await creation).json()).data;
    const estimateApi = `${api}/${estimate.id}`;
    const documentApi = `${estimateApi}/documents`;
    const estimatePath = estimateApi.slice(4);
    await expect(page).toHaveURL(new RegExp(estimatePath + "$"));
    await expect(page.getByRole("table").getByText(productName, { exact: true })).toBeVisible();
    const generate = page.getByRole("button", { name: "Generate PDF", exact: true });
    await expect(generate).toBeDisabled();
    const incomplete = await page.request.post(documentApi, { data: { version: 1 } });
    expect(incomplete.status()).toBe(422);
    expect((await incomplete.json()).error).toContain("lines 1, 2");

    const { data: saved } = await (await page.request.get(estimateApi)).json();
    const priced = await page.request.put(estimateApi, {
      data: {
        version: saved.version, saveId: crypto.randomUUID(),
        pricing: {
          ...saved.worksheet.pricing, currency: "USD", discountType: "percent", discountValue: "10", taxRate: "5",
          notes: "PRIVATE_ESTIMATE_NOTE", assumptions: "PRIVATE_WORKSHEET_ASSUMPTION",
          customerNotes: "", customerAssumptions: "Based on supplied dimensions.",
          customerExclusions: "Removal of old cabinetry is excluded.", customerDecisions: "Confirm handle placement.",
        },
        lines: [
          { ...saved.worksheet.lines[0], variantId: showroom.olive, enteredSku: "CAB-101", quantity: "2", unitPrice: "123.45", notes: "PRIVATE_LINE_NOTE" },
          { ...saved.worksheet.lines[1], quantity: "3", unitPrice: "10" },
          { id: crypto.randomUUID(), productId: null, name: "Installation", variantId: null, enteredSku: "", quantity: "1", unit: "Fixed amount", customUnit: "", unitPrice: "20", notes: "" },
        ],
      },
    });
    expect(priced.ok()).toBeTruthy();
    checked(await admin.from("products").update({ name: "Live catalogue replacement", sku: "LIVE-SKU" })
      .eq("id", cabinet).select("id"));

    await page.reload();
    await expect(page.getByRole("table").getByText(productName, { exact: true })).toBeVisible();
    await expect(page.getByLabel("Unit price for line 1")).toHaveValue("123.45");
    await expect(page.getByTestId("estimate-total")).toHaveText("USD 280.57");

    // Fail an actual storage upload on this isolated stack, then restore the bucket and retry.
    checked(await admin.storage.updateBucket("estimate-documents", {
      public: false, fileSizeLimit: 26214400, allowedMimeTypes: ["text/plain"],
    }));
    try {
      const failed = page.waitForResponse((response) => response.url().endsWith(documentApi) && response.request().method() === "POST");
      await generate.click();
      expect((await failed).status()).toBe(500);
      await expect(page.getByRole("alert").filter({ hasText: "Could not generate the PDF" })).toBeVisible();
      const [attempt] = checked(await admin.from("estimate_documents").select("id,status,generated_at,storage_path")
        .eq("estimate_id", estimate.id));
      expect(attempt).toMatchObject({ status: "failed", generated_at: null });
      expect((await admin.storage.from("estimate-documents").download(attempt.storage_path)).error).toBeTruthy();
      expect((await page.request.get(`${documentApi}/${attempt.id}`)).status()).toBe(404);
    } finally {
      checked(await admin.storage.updateBucket("estimate-documents", {
        public: false, fileSizeLimit: 26214400, allowedMimeTypes: ["application/pdf"],
      }));
    }

    async function generateAndDownload(version: number) {
      const created = page.waitForResponse((response) => response.url().endsWith(documentApi) && response.request().method() === "POST");
      await generate.click();
      const response = await created;
      expect(response.status()).toBe(201);
      const { data } = await response.json();
      expect(data).toMatchObject({ estimate_version: version, status: "ready" });
      const download = page.waitForEvent("download");
      await page.getByRole("link", { name: `Download PDF for saved version ${version}` }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(new RegExp(`-v${version}-.*\\.pdf$`));
      const path = testInfo.outputPath(`estimate-v${version}.pdf`);
      await file.saveAs(path);
      const text = execFileSync("pdftotext", ["-layout", path, "-"], { encoding: "utf8" });
      const images = execFileSync("pdfimages", ["-list", path], { encoding: "utf8" })
        .split("\n").filter((line) => /^\s*\d+\s+\d+\s+image\s+80\s+45\b/.test(line));
      return { id: data.id as string, path, text, images, bytes: await readFile(path) };
    }

    const first = await generateAndDownload(2);
    const pages = first.text.split("\f").filter((part) => part.trim());
    expect(pages.length).toBeGreaterThan(2);
    for (const part of pages) expect(part).toContain("SKU / Variant");
    expect(first.text).toContain("estimate-owner");
    expect(first.text).toContain("24 Market Road");
    expect(first.text).toContain("sales@showroom.test");
    expect(first.text).toContain("Mira Shah");
    expect(first.text).toContain("Kitchen visit");
    expect(first.text).toContain(productName);
    expect(first.text).toMatch(/CAB-101\s+2\s+Each\s+USD 123\.45\s+USD 246\.90/);
    expect(first.text).toContain("QTZ-201");
    expect(first.text).toContain("Satin finish");
    expect(first.text).toContain("Honey oak");
    expect(first.text).toContain("End of the long cabinet specification.");
    expect(first.text).toMatch(/Product subtotal\s+USD 276\.90/);
    expect(first.text).toMatch(/Additional charges\s+USD 20\.00/);
    expect(first.text).toMatch(/Discount\s+- USD 29\.69/);
    expect(first.text).toMatch(/Tax\s+USD 13\.36/);
    expect(first.text).toMatch(/Estimated grand total\s+USD 280\.57/);
    expect(first.text).toContain("Based on supplied dimensions.");
    expect(first.text).toContain("Removal of old cabinetry is excluded.");
    expect(first.text).toContain("Confirm handle placement.");
    expect(first.text).not.toMatch(/Customer notes|PRIVATE_|Live catalogue replacement|installation happen in June/);
    expect(first.images).toHaveLength(1);
    await testInfo.attach("Original estimate PDF", { path: first.path, contentType: "application/pdf" });

    const logoPath = `${vendorId}/logo/estimate-pdf-logo.png`;
    checked(await admin.storage.from("catalog-assets").upload(logoPath, png, { contentType: "image/png" }));
    assets.push({ bucket: "catalog-assets", path: logoPath });
    checked(await admin.from("vendors").update({ logo_path: logoPath }).eq("id", vendorId).select("id"));
    await page.getByLabel("Quantity for line 1").fill("4");
    await page.getByText(/^Notes and assumptions/).click();
    await page.getByLabel("Customer-facing notes", { exact: true }).fill("Please confirm delivery access.");
    await expect(generate).toBeDisabled();
    const saving = page.waitForResponse((response) => response.url().endsWith(estimateApi) && response.request().method() === "PUT");
    await page.getByRole("button", { name: "Save Estimate" }).click();
    expect((await saving).ok()).toBeTruthy();
    await expect(generate).toBeEnabled();
    expect((await page.request.post(documentApi, { data: { version: 2 } })).status()).toBe(409);
    const second = await generateAndDownload(3);
    expect(second.id).not.toBe(first.id);
    expect(second.images).toHaveLength(2);
    expect(second.text).toContain("Please confirm delivery access.");
    expect(second.text).toMatch(/CAB-101\s+4\s+Each\s+USD 123\.45\s+USD 493\.80/);
    expect(second.text).toMatch(/Estimated grand total\s+USD 513\.89/);
    await page.reload();
    await page.getByText("PDF history", { exact: true }).click();
    await expect(page.getByRole("link", { name: `Download ${first.id.slice(0, 8)}` })).toBeVisible();
    const original = await page.request.get(`${documentApi}/${first.id}`);
    expect(original.headers()["cache-control"]).toContain("no-store");
    expect(await original.body()).toEqual(first.bytes);

    const outsider = await browser.newContext({ baseURL });
    try {
      expect((await outsider.request.get(`${documentApi}/${first.id}`)).status()).toBe(401);
      const other = await outsider.newPage();
      await login(other, showroom.other);
      expect((await outsider.request.get(`${documentApi}/${first.id}`)).status()).toBe(404);
      expect((await outsider.request.post(documentApi, { data: { version: 3 } })).status()).toBe(404);
      const client = createClient(url!, anon!, { auth: { persistSession: false } });
      expect((await client.auth.signInWithPassword({ email: showroom.other, password })).error).toBeNull();
      const record = checked(await admin.from("estimate_documents").select("storage_path").eq("id", first.id).single());
      expect((await client.from("estimate_documents").select("id").eq("id", first.id)).error).toBeTruthy();
      expect((await client.storage.from("estimate-documents").download(record.storage_path)).error).toBeTruthy();
    } finally {
      await outsider.close();
    }
  });

fixture("public link saves are confirmed, retried safely, and revalidated after reconnect", async ({ browser, baseURL, showroom }) => {
  const token = crypto.randomUUID().replaceAll("-", "");
  checked(await showroom.admin.from("sessions").update({ share_token: token, public_access: "published" })
    .eq("id", showroom.sessionId).select("id").single());
  const context = await browser.newContext({ baseURL });
  try {
    const customer = await context.newPage();
    const endpoint = `/api/session/${token}/events`;
    const sessionPath = `/session/${token}`;
    const product = customer.locator(`[data-product-id="${showroom.extra}"]`);
    const save = product.getByRole("button", { name: "Save", exact: true });
    const saved = product.getByRole("button", { name: "Saved", exact: true });
    const retry = product.getByRole("button", { name: "Retry change" });
    let failure: "http" | "malformed" | undefined = "http";
    await customer.route(`**${endpoint}`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const { eventType } = route.request().postDataJSON();
      if (failure === "http" && eventType === "product_shortlisted") {
        failure = undefined;
        return route.fulfill({ status: 503, json: { error: "Test failure" } });
      }
      if (failure === "malformed" && eventType === "note_added") {
        failure = undefined;
        expect((await route.fetch()).ok()).toBeTruthy();
        return route.fulfill({ status: 200, json: { data: { recorded: true } } });
      }
      return route.continue();
    });
    await customer.goto(sessionPath);
    await save.click();
    await expect(save).toHaveAttribute("aria-pressed", "false");
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(saved).toHaveAttribute("aria-pressed", "true");
    await customer.reload();
    await expect(saved).toBeVisible();

    await product.getByText("Details and notes").click();
    const draft = product.getByRole("textbox", { name: "Note for Brass Pull" });
    await draft.fill("Delivery after the tile installation");
    failure = "malformed";
    await product.getByRole("button", { name: "Add note" }).click();
    await expect(draft).toHaveValue("Delivery after the tile installation");
    await expect(product.getByText("Delivery after the tile installation", { exact: true })).toHaveCount(0);
    await retry.click();
    await expect(draft).toHaveValue("");
    await expect(product.getByText("Delivery after the tile installation", { exact: true })).toHaveCount(1);

    await context.setOffline(true);
    await expect(customer.getByText("Offline. Changes are not saved.")).toBeVisible();
    await saved.click();
    await expect(retry).toBeDisabled();
    await expect(saved).toHaveAttribute("aria-pressed", "true");

    const other = await browser.newContext({ baseURL });
    try {
      const latest = (await (await other.request.get(endpoint)).json()).data;
      const discussed = await other.request.post(endpoint, { data: {
        eventType: "discussed", productId: showroom.extra, metadata: { selected: true },
        requestId: crypto.randomUUID(), expectedVersion: latest.selectionVersion,
      } });
      expect(discussed.ok()).toBeTruthy();
    } finally {
      await other.close();
    }
    await context.setOffline(false);
    await expect(retry).toBeEnabled();
    await retry.click();
    await expect(product.getByText("Selections changed.", { exact: false })).toBeVisible();
    await expect(saved).toHaveAttribute("aria-pressed", "true");

    const events = checked(await showroom.admin.from("session_events").select("event_type")
      .eq("session_id", showroom.sessionId).eq("product_id", showroom.extra));
    expect(events.filter(({ event_type }) => event_type === "note_added")).toHaveLength(1);
    expect(events.filter(({ event_type }) => event_type === "product_shortlisted")).toHaveLength(1);
  } finally {
    await context.close();
  }
});

fixture("staff can revoke and replace public links independently of internal access", async ({ page, browser, baseURL, showroom }) => {
  const sessionPath = `/sessions?session=${showroom.sessionId}`;
  const accessPath = `/api/sessions/${showroom.sessionId}/public-access`;
  const stored = checked(await showroom.admin.from("sessions").select("share_token")
    .eq("id", showroom.sessionId).single());
  const token = stored.share_token.replaceAll("-", "");
  checked(await showroom.admin.from("sessions").update({ share_token: token, public_access: "unpublished", status: "archived" })
    .eq("id", showroom.sessionId).select("id").single());
  checked(await showroom.admin.from("session_products").update({ sales_note: "Staff-only fixture note" })
    .eq("session_id", showroom.sessionId).eq("product_id", showroom.cabinet).select("product_id").single());
  const publicPath = `/session/${token}`;
  const eventsPath = `/api${publicPath}/events`;
  const anonymous = await browser.newContext({ baseURL });
  const other = await browser.newContext({ baseURL });
  try {
    const customer = await anonymous.newPage();
    await customer.goto(publicPath);
    await expect(customer.getByRole("heading", { name: "This customer link is unavailable" })).toBeVisible();
    expect((await anonymous.request.patch(accessPath, { data: {} })).status()).toBe(401);

    await login(page, showroom.owner, `${sessionPath}&status=all`);
    const actions = page.getByRole("button", { name: "More session actions" });
    await actions.click();
    await page.getByRole("menuitem", { name: "Publish link", exact: true }).click();
    await expect(page.getByText("Link published", { exact: true })).toBeVisible();
    await customer.reload();
    await expect(customer.getByRole("heading", { name: "Kitchen visit" })).toBeVisible();
    expect(await customer.content()).not.toContain("Staff-only fixture note");

    await actions.click();
    await page.getByRole("menuitem", { name: "Unpublish link" }).click();
    await expect(page.getByText("Link unpublished", { exact: true })).toBeVisible();
    const note = { requestId: crypto.randomUUID(), eventType: "note_added",
      productId: showroom.cabinet, metadata: { note: "Must stay blocked" } };
    expect((await anonymous.request.post(eventsPath, { data: note })).status()).toBe(404);

    const outsider = await other.newPage();
    await login(outsider, showroom.other);
    expect((await outsider.request.patch(accessPath, {
      data: { action: "publish", expectedAccess: "unpublished", expectedToken: token },
    })).status()).toBe(404);

    await actions.click();
    await page.getByRole("menuitem", { name: "Revoke link" }).click();
    await page.getByRole("button", { name: "Revoke link", exact: true }).click();
    await expect(page.getByText("Link revoked", { exact: true })).toBeVisible();
    await actions.click();
    await page.getByRole("menuitem", { name: "Reopen session" }).click();
    await expect(page.getByText("Session reopened", { exact: true })).toBeVisible();
    expect((await anonymous.request.get(eventsPath)).status()).toBe(404);
    expect((await anonymous.request.post(eventsPath, { data: note })).status()).toBe(404);
    await page.getByRole("tab", { name: "Estimates", exact: true }).click();
    await expect(page.getByRole("button", { name: "Create Estimate", exact: true })).toBeVisible();

    await actions.click();
    await page.getByRole("menuitem", { name: "Publish new link" }).click();
    await expect(page.getByText("Link published", { exact: true })).toBeVisible();
    const newToken = checked(await showroom.admin.from("sessions").select("share_token")
      .eq("id", showroom.sessionId).single()).share_token;
    expect(newToken).not.toBe(token);
    expect((await anonymous.request.get(`/api/session/${newToken}/events`)).ok()).toBeTruthy();
    expect((await anonymous.request.get(eventsPath)).status()).toBe(404);
  } finally {
    await anonymous.close();
    await other.close();
  }
});

fixture("creates a customer visit and archives it without losing its products", async ({ page, showroom }) => {
  await login(page, showroom.owner, "/sessions/create");
  await page.getByLabel("Project name").fill("QA kitchen consultation");
  await page.getByLabel("Customer", { exact: true }).fill("QA customer");
  await page.getByRole("button", { name: "Add products", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add products" });
  await picker.getByRole("button", { name: /CAB-BASE.*Cabinet/ }).click();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await page.getByRole("button", { name: "Create internal session" }).click();
  await expect(page.getByText("Public access is unpublished.", { exact: false })).toBeVisible();

  const session = checked(await showroom.admin.from("sessions")
    .select("id, customer_name").eq("vendor_id", showroom.vendorId).eq("title", "QA kitchen consultation").single());
  expect(session.customer_name).toBe("QA customer");
  await page.goto(`/sessions?session=${session.id}`);
  await page.getByRole("button", { name: "More session actions" }).click();
  await page.getByRole("menuitem", { name: "Archive session" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Archive this session?" });
  await expect(confirm.getByRole("button", { name: "Keep active" })).toBeFocused();
  await confirm.getByRole("button", { name: "Archive session" }).click();
  await expect(confirm).toBeHidden();
  const relations = checked(await showroom.admin.from("sessions")
    .select("status, session_products(product_id)").eq("id", session.id).single());
  expect(relations.status).toBe("archived");
  expect(relations.session_products).toEqual([{ product_id: showroom.cabinet }]);
});

fixture("resumes onboarding, saves showroom details and signs out of the workspace", async ({ page, showroom }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await login(page, showroom.owner, "/dashboard");
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/dashboard$/);

  checked(await showroom.admin.from("vendors").update({ onboarding: newOnboarding() }).eq("id", showroom.vendorId).select("id"));
  await page.goto("/onboarding");
  await page.getByLabel(/Showroom \/ business name/).fill("QA showroom profile");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/step=catalogue/);
  const profile = checked(await showroom.admin.from("vendors")
    .select("business_name, onboarding").eq("id", showroom.vendorId).single());
  expect(profile.business_name).toBe("QA showroom profile");
  expect(profile.onboarding.steps.profile.status).toBe("completed");
  // A slow or unavailable onboarding endpoint must never block the editor.
  let setupWrites = 0;
  await page.route("**/api/onboarding", route => {
    setupWrites++;
    return route.abort();
  });
  await page.getByRole("button", { name: "Add a product", exact: true }).click();
  const editor = page.getByRole("dialog", {name:"Add product"});
  await expect(editor).toBeVisible({timeout:3000});
  await editor.getByLabel("Product name").fill("Setup sample");
  await editor.getByLabel("SKU", {exact:true}).fill("SETUP-001");
  await editor.getByRole("button", {name:"Create product"}).click();
  await expect(editor).toBeHidden();
  await expect(page.getByText("Setup sample added.")).toBeVisible();
  const sample = page.getByRole("checkbox", { name: /Setup sample/ });
  await expect(sample).toBeChecked();
  await sample.uncheck();
  await expect(page.getByRole("button", {name: "Create customer link (0)"})).toBeDisabled();
  await sample.check();
  for (const width of [375, 480, 481, 768, 1024, 1025, 1440]) {
    await page.setViewportSize({width, height: 900});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.getByLabel("Customer name (optional)").fill("Sample customer");
  await page.getByRole("button", {name: "Create customer link (1)"}).click();
  await expect(page.getByRole("button", {name: "Copy link"})).toBeVisible();
  const link = await page.getByLabel("Customer link", {exact:true}).inputValue();
  const anonymous = await page.context().browser()!.newPage();
  try {
    await anonymous.goto(link);
    await expect(anonymous.getByRole("button", {name:"Preview Setup sample"})).toBeVisible();
    await expect(anonymous.getByRole("button", {name:/^Preview /})).toHaveCount(1);
  } finally {
    await anonymous.close();
  }
  expect(setupWrites).toBe(0);
  await page.unroute("**/api/onboarding");
  await page.goto("/onboarding");
  await expect(page.getByText(/catalogue/i).first()).toBeVisible();

  await page.getByRole("button", { name: "Account menu" }).filter({ visible: true }).last().click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  expect((await page.request.get("/api/bootstrap")).status()).toBe(401);
});

fixture("captures authenticated routes across the viewport matrix", async ({ page, context, showroom }, info) => {
  await login(page, showroom.owner, "/dashboard");
  const estimate = await page.request.post(`/api/sessions/${showroom.sessionId}/estimates`, { data: { revision: 1 } });
  expect(estimate.ok()).toBeTruthy();
  const { data } = await estimate.json();
  const routes = [
    { slug: "dashboard", path: "/dashboard", ready: () => page.getByText("Session activity", { exact: true }).first() },
    { slug: "catalogue", path: "/catalogue", ready: () => page.getByRole("heading", { name: "Saved catalogues", exact: true }) },
    { slug: "products", path: "/products", ready: () => page.getByRole("searchbox", { name: "Search products" }) },
    { slug: "sessions", path: "/sessions", ready: () => page.getByRole("searchbox", { name: "Filter sessions" }) },
    { slug: "session-creation", path: "/sessions/create", ready: () => page.getByLabel("Project name") },
    { slug: "estimate-worksheet", path: `/sessions/${showroom.sessionId}/estimates/${data.id}`, ready: () => page.getByTestId("estimate-total") },
    { slug: "design-studio", path: "/design-studio", ready: () => page.getByRole("heading", { name: "Design Studio" }).first() },
    { slug: "settings", path: "/settings", ready: () => page.getByRole("heading", { name: "Settings", exact: true }).first() },
  ];

  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 80, downloadThroughput: 10_000_000 / 8, uploadThroughput: 2_000_000 / 8,
  });

  for (const { slug, path, ready } of routes) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(ready()).toBeVisible();
    const timing = await page.evaluate(() => {
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      return {
        responseMs: Math.round(navigation.responseStart),
        usableMs: Math.round(performance.now()),
      };
    });
    await info.attach(`${slug}-timing`, { body: JSON.stringify(timing), contentType: "application/json" });
    console.log(JSON.stringify({ surface: slug, ...timing }));
    for (const { width, height } of responsiveProfiles) {
      await page.setViewportSize({ width, height });
      await page.screenshot({ path: info.outputPath(`${slug}-${width}.png`), animations: "disabled" });
      await expect.poll(
        () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        { message: `${slug} at ${width}px has document-level overflow` },
      ).toBe(0);
    }
    if (slug === "products") {
      await page.getByRole("button", { name: "Add product", exact: true }).click();
      const editor = page.getByRole("dialog");
      await expect(editor).toBeVisible();
      for (const { width, height } of responsiveProfiles) {
        await page.setViewportSize({ width, height });
        await page.screenshot({ path: info.outputPath(`product-editor-${width}.png`), animations: "disabled" });
        const bounds = await editor.boundingBox();
        expect(bounds!.width + bounds!.x).toBeLessThanOrEqual(width);
      }
    }
  }

  checked(await showroom.admin.from("vendors").update({ onboarding: newOnboarding() }).eq("id", showroom.vendorId).select("id"));
  await page.goto("/onboarding");
  await expect(page.getByLabel(/Showroom \/ business name/)).toBeVisible();
  for (const { width, height } of responsiveProfiles) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: info.outputPath(`onboarding-${width}.png`), animations: "disabled" });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});

fixture("next action opens customer notes across workspace breakpoints", async ({ page, showroom }) => {
  await login(page, showroom.owner, "/sessions");
  const notes = page.getByRole("button", { name: "Read notes", exact: true }).first();
  for (const width of [375, 480, 481, 1024, 1025, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(notes).toBeVisible();
    await notes.scrollIntoViewIfNeeded();
    await expect(notes).toBeInViewport({ ratio: 0.99 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await notes.click();
    await expect(page.getByRole("tab", { name: "Selections", selected: true })).toBeVisible();
    await expect(page.getByText("Can installation happen in June?")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

fixture("salesperson can edit a WhatsApp draft and schedule a follow-up without sending", async ({ page, showroom }) => {
  await login(page, showroom.owner, "/sessions");
  await page.getByRole("button", { name: "WhatsApp follow-up for Mira Shah" }).click();
  const dialog = page.getByRole("dialog", { name: "Follow up with Mira Shah" });
  await expect(dialog.getByLabel("Message", { exact: true })).toHaveValue(/Hi Mira Shah,/);
  await dialog.getByLabel("WhatsApp number").fill("+91 98765 43210");
  await dialog.getByLabel("Message", { exact: true }).fill("Mira, oak & walnut?");
  await expect(dialog.getByRole("link", { name: "Open WhatsApp" })).toHaveAttribute("href",
    "https://wa.me/919876543210?text=Mira%2C%20oak%20%26%20walnut%3F");
  for (const width of [375, 480, 481, 1024, 1025, 1440]) {
    await page.setViewportSize({width, height: 800});
    expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await dialog.getByRole("button", { name: "Remind tomorrow, 10 am" }).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/dashboard");
  const row = page.locator("#scheduled li").filter({hasText: "Mira Shah"});
  await row.getByRole("button", { name: "WhatsApp" }).click();
  await dialog.getByRole("button", { name: "Mark done" }).click();
  await expect(row).toHaveCount(0);
});

fixture("showroom picks stay separate from customer choices at all layout boundaries", async ({page, browser, baseURL, showroom}) => {
  const token = crypto.randomUUID().replaceAll("-", "");
  checked(await showroom.admin.from("sessions").update({share_token:token,public_access:"published"})
    .eq("id", showroom.sessionId).select("id").single());
  await login(page, showroom.owner, `/sessions?session=${showroom.sessionId}&tab=customer`);
  await page.getByText("Recommend products to the customer", {exact:false}).click();
  const saved = page.waitForResponse(response => response.url().endsWith("/selections") && response.request().method() === "PATCH");
  await page.getByRole("checkbox", {name:/CAB-BASE/}).check();
  expect((await saved).ok()).toBe(true);
  const visitor = await browser.newContext({baseURL});
  try {
    const customer = await visitor.newPage();
    await customer.goto(`/session/${token}/shortlist`);
    await expect(customer.getByText("Showroom pick", {exact:true})).toBeVisible();
    const compare = customer.getByRole("button", {name:"Compare selections"});
    await compare.click();
    const dialog = customer.getByRole("dialog");
    for (const width of [375,480,481,1024,1025,1440]) {
      await customer.setViewportSize({width, height:800});
      await expect(dialog).toBeVisible();
      expect(await customer.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const choice = dialog.getByLabel("Decision for Cabinet");
    await choice.selectOption("undecided");
    await expect(choice).toHaveValue("undecided");
    await customer.keyboard.press("Escape");
    await customer.getByRole("button", {name:"Review undecided"}).click();
    await expect(customer.getByLabel("Decision for Quartz Countertop")).toHaveCount(0);
    await expect(customer.getByText("Showroom pick", {exact:true})).toBeVisible();
    await customer.reload();
    await expect(customer.getByLabel("Decision for Cabinet")).toHaveValue("undecided");
  } finally {
    await visitor.close();
  }
});

fixture("owner sees outstanding pricing requests across periods and screen widths", async ({page, showroom}) => {
  checked(await showroom.admin.from("session_events").insert({
    vendor_id: showroom.vendorId, session_id: showroom.sessionId, event_type:"estimate_requested",
    metadata: {items:[{id:showroom.cabinet,name:"Cabinet",sku:"CAB-BASE"}]},
    created_at: new Date(Date.now() - 100 * 86400000).toISOString(),
  }).select("id"));
  await login(page, showroom.owner, "/dashboard?days=7");
  const overview = page.getByRole("region", {name:"Showroom overview"});
  const work = overview.getByRole("region", {name:"Open work"});
  const first = work.getByRole("button", {name:/First quote due/});
  await expect(first).toContainText("1");
  await first.click();
  const customer = work.getByRole("link", {name:/Mira Shah/});
  await expect(customer).toHaveAttribute("href", `/sessions?status=all&session=${showroom.sessionId}&tab=estimates`);
  for (const width of [375,480,481,1024,1025,1440]) {
    await page.setViewportSize({width,height:900});
    expect(await overview.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(customer).toBeVisible();
  }
  await overview.getByRole("button",{name:"Sales outcomes"}).click();
  await expect(overview.getByText("Booked sales")).toBeVisible();
  await overview.getByRole("button",{name:"Estimate details"}).click();
  await expect(overview.getByText("Incomplete estimates")).toBeVisible();
});
