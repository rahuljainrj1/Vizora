import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { signIn } from "./browser-sign-in";

const password = "Customer-workflow-Password123!";
const url = process.env.CUSTOMER_SESSION_TEST_SUPABASE_URL;
const anon = process.env.CUSTOMER_SESSION_TEST_SUPABASE_ANON_KEY;
const service = process.env.CUSTOMER_SESSION_TEST_SUPABASE_SERVICE_ROLE_KEY;

function checked<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  if (data == null) throw new Error("Missing customer workflow fixture data.");
  return data;
}

test("customer can save and recover shortlist and comparison state; guarded operations remain isolated", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  if (!url || !anon || !service || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
    throw new Error("Use a disposable loopback Supabase project for CUSTOMER_SESSION_TEST_SUPABASE_URL, CUSTOMER_SESSION_TEST_SUPABASE_ANON_KEY and CUSTOMER_SESSION_TEST_SUPABASE_SERVICE_ROLE_KEY.");
  }
  const admin: SupabaseClient = createClient(url, service, { auth: { persistSession: false } });
  const userIds: string[] = [];
  const vendorIds: string[] = [];
  let sessionId = "";
  let token = "";
  const products: string[] = [];
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 1000 }, recordVideo: { dir: "output/playwright/customer-session" } });
  const workflowPage = await ctx.newPage();
  try {
    async function createWorkspace(name: string) {
      const email = `${name}-${crypto.randomUUID()}@vizora.test`;
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw error;
      if (!data.user) throw new Error("Could not create test user.");
      userIds.push(data.user.id);
      const vendor = checked(await admin.from("vendors").insert({ owner_user_id: data.user.id, business_name: name }).select("id").single());
      vendorIds.push(vendor.id);
      return { email, vendorId: vendor.id as string };
    }

    const owner = await createWorkspace("Customer workflow showroom");
    const other = await createWorkspace("Other customer workflow showroom");
    const productRows = checked(await admin.from("products").insert([
      { vendor_id: owner.vendorId, name: "Oak cabinet", sku: `OAK-${crypto.randomUUID().slice(0, 8)}`, material_type: "Oak", finish_color: "Natural" },
      { vendor_id: owner.vendorId, name: "Walnut cabinet", sku: `WAL-${crypto.randomUUID().slice(0, 8)}`, material_type: "Walnut", finish_color: "Dark" },
      { vendor_id: other.vendorId, name: "Private showroom product", sku: `OTHER-${crypto.randomUUID().slice(0, 8)}` },
    ]).select("id,vendor_id"));
    products.push(...productRows.filter((row) => row.vendor_id === owner.vendorId).map((row) => row.id));
    const foreignProduct = productRows.find((row) => row.vendor_id === other.vendorId)!.id as string;

    await signIn(workflowPage, owner.email, password, "/sessions");
    const create = await workflowPage.request.post("/api/sessions", {
      data: { title: "Customer workflow", customerName: "Alex Customer", productIds: products, publish: false },
    });
    expect(create.ok()).toBeTruthy();
    const created = (await create.json()).data;
    sessionId = created.session.id;
    token = created.session.share_token;
    expect(created.url).toBeNull();
    expect((await workflowPage.request.get(`/api/session/${token}/events`)).status()).toBe(404);
    const publish = await workflowPage.request.patch(`/api/sessions/${sessionId}/public-access`, {
      data: { action: "publish", expectedAccess: "unpublished", expectedToken: token },
    });
    expect(publish.ok()).toBeTruthy();
    const shareURL = new URL(`/session/${token}`, baseURL).toString();

    await workflowPage.goto(shareURL);
    await expect(workflowPage.getByRole("heading", { name: "Design Studio" })).toBeVisible();
    const originalViewport = workflowPage.viewportSize();
    for (const width of [375,480,481,1024,1025,1440]) {
      await workflowPage.setViewportSize({width,height:900});
      await expect(workflowPage.getByRole("group", { name:"Finishes" })).toBeVisible();
      expect(await workflowPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    if (originalViewport) await workflowPage.setViewportSize(originalViewport);
    await workflowPage.getByRole("button",{name:"Preview Walnut cabinet"}).click();
    await expect(workflowPage.getByRole("heading",{name:"Walnut cabinet"})).toBeVisible();
    await workflowPage.getByRole("button",{name:"Preview Oak cabinet"}).click();
    await expect(workflowPage.getByRole("heading",{name:"Oak cabinet"})).toBeVisible();
    await workflowPage.getByRole("button", { name: "Save to shortlist" }).click();
    await expect(workflowPage.getByRole("button",{ name:"Shortlisted", exact:true })).toBeVisible();
    await workflowPage.getByRole("link",{name:"My Selections"}).click();
    await expect(workflowPage.getByRole("heading",{name:"Shortlisted materials"})).toBeVisible();
    await workflowPage.getByRole("link", { name: "All products (2)" }).click();
    await expect(workflowPage.getByRole("group", { name: "Finishes" }).getByRole("button")).toHaveCount(2);
    await workflowPage.getByRole("link",{name:"Estimates",exact:true}).click();
    await expect(workflowPage.getByText("Ready for pricing")).toBeVisible();
    await expect(workflowPage.getByRole("button",{name:"Request estimate"})).toBeVisible();

    await workflowPage.getByRole("link", { name: "Compare" }).click();
    await expect(workflowPage.getByRole("heading", { name: "Compare products" })).toBeVisible();
    await workflowPage.getByRole("button", { name: /^Oak cabinet/ }).click();
    await expect(workflowPage.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await workflowPage.getByRole("button", { name: /^Walnut cabinet/ }).click();
    await expect(workflowPage.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    await expect(workflowPage.getByText("2 / 3 selected")).toBeVisible();
    await workflowPage.reload();
    await expect(workflowPage.getByText("2 / 3 selected")).toBeVisible();
    await expect(workflowPage.getByRole("button", { name: /^Oak cabinet/ })).toHaveAttribute("aria-pressed", "true");
    await expect(workflowPage.getByRole("button", { name: /^Walnut cabinet/ })).toHaveAttribute("aria-pressed", "true");

    for (const width of [375, 480, 481, 768, 1024, 1025, 1440]) {
      await workflowPage.setViewportSize({ width, height: 900 });
      expect(await workflowPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    const walnut = workflowPage.getByRole("article").filter({ hasText: "Walnut cabinet" });
    await walnut.getByRole("button", { name: "Confirm this choice" }).click();
    await expect(walnut.getByRole("status")).toContainText("Confirmed · Walnut cabinet");
    await workflowPage.reload();
    await expect(walnut.getByRole("status")).toContainText("Confirmed · Walnut cabinet");
    await walnut.getByRole("button", { name: "Undo confirmation" }).click();
    await expect(walnut.getByRole("button", { name: "Confirm this choice" })).toBeEnabled();

    const newContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const fresh = await newContext.newPage();
    await fresh.goto(shareURL);
    await expect(fresh.getByRole("heading", { name: "Design Studio" })).toBeVisible();
    await expect(fresh.getByRole("button", { name: "Shortlisted", exact: true })).toBeVisible();
    await fresh.getByRole("link", { name: "Compare" }).click();
    await expect(fresh.getByText("2 / 3 selected")).toBeVisible();
    await expect(fresh.getByRole("button", { name: /^Oak cabinet/ })).toHaveAttribute("aria-pressed", "true");
    await expect(fresh.getByRole("button", { name: /^Walnut cabinet/ })).toHaveAttribute("aria-pressed", "true");

    const eventsUrl = `/api/session/${token}/events`;
    const state = await fresh.request.get(eventsUrl);
    expect(state.ok()).toBeTruthy();
    expect((await state.json()).data.comparisonProductIds).toHaveLength(2);

    // Clearing a comparison must survive a reload just like selecting a pair.
    for (const name of ["Oak cabinet", "Walnut cabinet"]) {
      await fresh.getByRole("button", { name: `Remove ${name} from comparison` }).click();
      await expect(fresh.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
    }
    await fresh.reload();
    await expect(fresh.getByText("0 / 3 selected")).toBeVisible();
    const cleared = await fresh.request.get(eventsUrl).then(r => r.json());
    expect(cleared.data.comparisonProductIds).toEqual([]);
    const base = { eventType: "product_shortlisted", productId: products[0], metadata: { selected: false }, expectedVersion: cleared.data.selectionVersion };
    const requestId = crypto.randomUUID();
    const firstWrite = await fresh.request.post(eventsUrl, { data: { ...base, requestId } });
    expect(firstWrite.status()).toBe(200);
    const retryWrite = await fresh.request.post(eventsUrl, { data: { ...base, requestId } });
    expect(retryWrite.status()).toBe(200);
    expect((await admin.from("session_events").select("id", { count: "exact", head: true }).eq("session_id", sessionId).eq("event_type", "product_shortlisted")).count).toBe(3);

    const stale = await fresh.request.post(eventsUrl, { data: { ...base, requestId: crypto.randomUUID() } });
    expect(stale.status()).toBe(409);
    const foreign = await fresh.request.post(eventsUrl, { data: {
      requestId: crypto.randomUUID(), eventType: "comparison_changed", expectedVersion: (await fresh.request.get(eventsUrl).then((r) => r.json())).data.selectionVersion,
      metadata: { compareIds: [foreignProduct] },
    } });
    expect(foreign.status()).toBe(422);

    const unpublished = checked(await admin.from("sessions").insert({
      vendor_id: owner.vendorId, title: "Unpublished", share_token: crypto.randomUUID().replaceAll("-", ""),
    }).select("id,share_token").single());
    const unavailable = await fresh.request.get(`/api/session/${unpublished.share_token}/events`);
    expect(unavailable.status()).toBe(404);

    const revoke = await workflowPage.request.patch(`/api/sessions/${sessionId}/public-access`, {
      data: { action: "revoke", expectedAccess: "published", expectedToken: token },
    });
    expect(revoke.ok()).toBeTruthy();
    expect((await fresh.request.get(eventsUrl)).status()).toBe(404);
    expect((await fresh.request.post(eventsUrl, { data: { ...base, requestId: crypto.randomUUID() } })).status()).toBe(404);

    const limitedToken = crypto.randomUUID().replaceAll("-", "");
    for (let index = 0; index < 120; index++) {
      const { error } = await admin.rpc("consume_public_session_rate_limit", {
        p_token: limitedToken, p_ip: "198.51.100.45", p_scope: "read", p_token_limit: 120, p_ip_limit: 600, p_window_seconds: 60,
      });
      if (error) throw new Error(error.message);
    }
    const rateLimited = await fresh.request.get(`/api/session/${limitedToken}/events`);
    expect(rateLimited.status()).toBe(429);
    expect(rateLimited.headers()["retry-after"]).toBeTruthy();
    await newContext.close();
  } finally {
    await ctx.close();
    if (sessionId) await admin.from("sessions").delete().eq("id", sessionId);
    for (const vendorId of vendorIds) await admin.from("vendors").delete().eq("id", vendorId);
    for (const userId of userIds) await admin.auth.admin.deleteUser(userId);
  }
});
