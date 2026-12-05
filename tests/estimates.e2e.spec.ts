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
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(next.replace("?", "\\?") + "$"));
}

const fixture = test.extend<{
  showroom: {
    owner: string; other: string; vendorId: string; sessionId: string; emptyId: string;
    cabinet: string; top: string; extra: string; olive: string;
    admin: SupabaseClient;
  };
}>({
  showroom: async ({}, run) => {
    if (!url || !anon || !service || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
      throw new Error("Configure ESTIMATE_TEST_SUPABASE_URL, ESTIMATE_TEST_SUPABASE_ANON_KEY and ESTIMATE_TEST_SUPABASE_SERVICE_ROLE_KEY for a disposable local Supabase stack.");
    }
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const users: string[] = [];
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
      await run({ owner: owner.email, other: other.email, vendorId, sessionId, emptyId, cabinet, top, extra, olive, admin });
    } finally {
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
  const original = page.getByRole("region", { name: "Customer selections" });
  await expect(original.getByText("Cabinet")).toBeVisible();
  await expect(original.getByText("Quartz Countertop")).toBeVisible();

  const creation = page.waitForResponse((response) => response.url().endsWith(api) && response.request().method() === "POST");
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
  await expect(original.getByText("Quartz Countertop")).toBeVisible();

  checked(await showroom.admin.from("products").update({
    name: "Renamed Cabinet", sku: "CAB-NEW", description: "New description",
  }).eq("id", showroom.cabinet).select("id"));
  checked(await showroom.admin.from("product_options").update({ label: "New Olive", sku: "NEW-OLIVE" })
    .eq("id", showroom.olive).select("id"));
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
  await page.getByRole("button", { name: "Create New Draft" }).click();
  await expect(page.getByText(/Revision 2 · Created/)).toBeVisible();
  expect(page.url()).not.toBe(first);
  await expect(page.getByRole("table").getByText("Quartz Countertop")).toBeVisible();
  await expect(page.getByRole("table").getByText("Brass Pull")).toHaveCount(0);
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
    const summary = page.getByRole("region", { name: "Customer selections" });
    await expect(summary.getByRole("heading", { name: "Kitchen finishes" })).toBeVisible();
    await summary.getByLabel("Filter selections").selectOption("Confirmed");
    await expect(summary.getByText("Cabinet")).toBeVisible();
    await expect(summary.getByText("Quartz Countertop")).toHaveCount(0);
    await summary.getByLabel("Filter selections").selectOption("Alternatives");
    await expect(summary.getByText("Quartz Countertop")).toBeVisible();
    await summary.getByLabel("Filter selections").selectOption("Undecided");
    const brass = summary.getByRole("listitem").filter({ hasText: "Brass Pull" });
    await expect(brass.getByText("Will the brass match the tap?")).toBeVisible();
    await brass.getByText("Edit sales notes").click();
    await brass.getByLabel("Internal salesperson note for Brass Pull").fill("Private discount discussion");
    await brass.getByLabel("Unresolved question for Brass Pull").fill("Verify finish with the showroom.");
    await brass.getByRole("button", { name: "Save sales notes" }).click();
    await expect(brass.getByText("Private discount discussion", { exact: false })).toBeVisible();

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
    await summary.getByLabel("Filter selections").selectOption("Included in estimate");
    await expect(summary.getByText("Quartz Countertop")).toBeVisible();
    await expect(summary.getByText("Oak Panel")).toBeVisible();
    await expect(summary.getByText("Brass Pull")).toHaveCount(0);
    await summary.getByLabel("Filter selections").selectOption("Not included in estimate");
    await expect(summary.getByText("Private discount discussion", { exact: false })).toBeVisible();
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
