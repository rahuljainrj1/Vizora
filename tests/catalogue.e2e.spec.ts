import { test, expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { spawn, type ChildProcess } from "node:child_process";
import { createElement as el } from "react";
import { Document, Image, Page as PdfPage, Text, renderToFile } from "@react-pdf/renderer";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { join } from "node:path";
import { readFile } from "node:fs/promises";

const path = "tmp/pdfs/vizora-catalog-sample.pdf";
const config = {
  url: process.env.CATALOGUE_TEST_SUPABASE_URL ?? "",
  anon: process.env.CATALOGUE_TEST_SUPABASE_ANON_KEY ?? "",
  service: process.env.CATALOGUE_TEST_SUPABASE_SERVICE_ROLE_KEY ?? "",
};

type UserFixture = { email: string; password: string; id: string };
let admin: SupabaseClient;
let worker: ChildProcess;
let owner: UserFixture;
let other: UserFixture;
let vendorId: string;
let documentId: string;
let candidateId: string;
const password = "Catalogue-test-Password123!";

function assertSuccess(result: { error: { message: string } | null }) {
  if (result.error) throw new Error(result.error.message);
}

function value<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  assertSuccess(result);
  if (result.data == null) throw new Error("Expected fixture data.");
  return result.data;
}

async function createUser(username: string) {
  const email = username.toLowerCase().replaceAll(" ", "-") + "-" + crypto.randomUUID() + "@vizora.test";
  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { business_name: username },
  });
  assertSuccess(created);
  const user = created.data.user;
  if (!user) throw new Error("Supabase did not create a fixture user.");
  return { email, password, id: user.id };
}

async function login(page: Page, user: UserFixture) {
  await page.goto("/login?next=/catalogue");
  await page.getByLabel("Work email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/catalogue$/);
  await expect(page.getByRole("heading", { name: "Saved catalogues", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "PDF imports" }).click();
  await expect(page).toHaveURL(/tab=documents/);
  await expect(page.getByRole("button", { name: "Upload Catalogue", exact: true })).toBeVisible();
}

async function upload(page: Page, filename: string, bytes?: Buffer) {
  await page.getByRole("button", { name: "Upload Catalogue", exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Browse PDF files").setInputFiles({
    name: filename, mimeType: "application/pdf", buffer: bytes ?? await readFile(path),
  });
  await dialog.getByRole("button", { name: "Continue" }).click();
  await dialog.getByLabel("Manufacturer / brand").fill("Fixture Brand");
  await dialog.getByLabel("Product category").fill("Cabinet finish");
  const accepted = page.waitForResponse(response => response.url().endsWith("/api/catalogue") &&
    response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Upload and process" }).click();
  const response = await accepted;
  const body = await response.json();
  expect(response.status(), JSON.stringify(body)).toBe(201);
  const { data } = body;
  await expect(dialog.getByText("Uploaded · Queued")).toBeVisible();
  await dialog.getByRole("button", { name: "View uploads" }).click();
  return data.jobId as string;
}

async function openReview(page: Page, filename: string) {
  const document = page.getByRole("region", { name: "Uploaded documents" }).locator("article").filter({ hasText: filename });
  await document.getByRole("button", { name: "Review products" }).click();
  await expect(page).toHaveURL(/\?tab=review&document=[0-9a-f-]+$/i);
  await page.getByRole("button", { name: "Review", exact: true }).first().click();
  return page.getByRole("dialog");
}

async function active(page: Page, suffix = "") {
  const response = await page.request.get("/api/catalogue/active" + suffix);
  expect(response.ok()).toBeTruthy();
  return (await response.json()).data.products;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  if (!config.url || !config.anon || !config.service) throw new Error("Set CATALOGUE_TEST_SUPABASE_URL, CATALOGUE_TEST_SUPABASE_ANON_KEY and CATALOGUE_TEST_SUPABASE_SERVICE_ROLE_KEY for a disposable migrated Supabase project.");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(config.url).hostname)) {
    throw new Error("Run the catalogue suite against a disposable local Supabase stack.");
  }
  admin = createClient(config.url, config.service, { auth: { persistSession: false, autoRefreshToken: false } });
  [owner, other] = await Promise.all([createUser("Catalogue showroom"), createUser("Other showroom")]);
  worker = spawn(process.execPath, ["scripts/catalogue-worker.mjs"], {
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: config.url, SUPABASE_SERVICE_ROLE_KEY: config.service },
    stdio: ["ignore", "ignore", "inherit"],
  });
});

test.afterAll(async () => {
  if (worker && worker.exitCode === null && worker.signalCode === null) {
    const exited = new Promise(resolve => worker.once("exit", resolve));
    worker.kill("SIGTERM");
    const deadline = setTimeout(() => worker.kill("SIGKILL"), 12_000);
    try {
      await exited;
    } finally {
      clearTimeout(deadline);
    }
  }
  if (!admin) return;
  await Promise.all([owner, other].filter(Boolean).map(async user => {
    const vendorResult = await admin.from("vendors").select("id").eq("owner_user_id", user.id).maybeSingle();
    assertSuccess(vendorResult);
    const vendor = vendorResult.data;
    if (vendor) {
      // Fixtures live in a disposable stack. Remove every object allocated below this test vendor's prefix.
      async function clear(bucket: string, prefix: string) {
        const objects = value(await admin.storage.from(bucket).list(prefix));
        const paths = objects.filter(object => object.id).map(object => prefix + "/" + object.name);
        await Promise.all(objects.filter(object => !object.id).map(object => clear(bucket, prefix + "/" + object.name)));
        if (paths.length) value(await admin.storage.from(bucket).remove(paths));
      }
      await Promise.all([clear("catalogue-sources", vendor.id), clear("product-images", vendor.id)]);
      assertSuccess(await admin.from("vendors").delete().eq("id", vendor.id));
    }
    assertSuccess(await admin.auth.admin.deleteUser(user.id));
  }));
});

test("1. Upload a PDF, create a job and persist original, candidate and image", async ({ page }) => {
  await login(page, owner);
  await expect(page.getByRole("link", { name: "Catalogue", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upload your first catalogue" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search products" })).toBeHidden();
  const id = await upload(page, "manufacturer.pdf");
  await expect(page.getByText("manufacturer.pdf", { exact: true })).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "manufacturer.pdf" }).getByText("Ready for review")).toBeVisible();
  const job = value(await admin.from("ingestion_jobs").select("vendor_id,document_id,status").eq("id", id).single());
  vendorId = job.vendor_id;
  documentId = job.document_id;
  const document = value(await admin.from("catalog_documents").select("file_path,page_count,page_previews").eq("id", documentId).single());
  expect(document.page_count).toBe(3);
  expect(Object.keys(document.page_previews)).toEqual(["1", "2", "3"]);
  const original = value(await admin.storage.from("catalogue-sources").download(document.file_path));
  expect(Buffer.from(await original.arrayBuffer())).toEqual(await readFile(path));
  const candidate = value(await admin.from("catalogue_candidates").select("id,image_path,preview_path,source_page,original")
    .eq("document_id", documentId).single());
  candidateId = candidate.id;
  expect(candidate.source_page).toBe(3);
  expect(candidate.image_path).toBeNull();
  expect(value(await admin.storage.from("product-images").download(candidate.original.imageOptions[0].image)).size).toBeGreaterThan(1000);
  expect(value(await admin.storage.from("catalogue-sources").download(candidate.preview_path)).size).toBeGreaterThan(1000);
  expect(await active(page)).toEqual([]);
  const completion = page.getByRole("status").filter({ hasText: "Catalogue ready for review" });
  await expect(completion.getByRole("link", { name: "Review products" }))
    .toHaveAttribute("href", `/catalogue?tab=review&document=${documentId}`);
});

test("2. Review the source page and save corrected product fields", async ({ page }) => {
  await login(page, owner);
  const review = await openReview(page, "manufacturer.pdf");
  await expect(review.getByRole("img", { name: "Preview of page 3" })).toBeVisible();
  await expect(review.getByText("No image selected", { exact: true })).toBeVisible();
  await expect(review.getByRole("link", { name: "Open original PDF" })).toBeVisible();
  await expect.poll(() => review.getByRole("img", { name: "Preview of page 3" }).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await review.getByRole("button", { name: "Previous page" }).click();
  await expect(review.getByRole("img", { name: "Preview of page 2" })).toBeVisible();
  await review.getByRole("button", { name: "Next page" }).click();
  await review.getByLabel("Product name", { exact: true }).fill("Corrected sample railing");
  await review.getByLabel("Colour", { exact: true }).fill("Pearl white");
  const before = value(await admin.from("catalogue_candidates").select("image_path,original").eq("id", candidateId).single());
  const bytes = await sharp({ create: { width: 160, height: 120, channels: 3, background: "#ece3cc" } })
    .png().toBuffer();
  await review.getByLabel("Category", { exact: true }).fill("Cabinet finish");
  await review.getByLabel("Replace image", { exact: true }).setInputFiles({
    name: "correction.png", mimeType: "image/png", buffer: bytes,
  });
  await review.getByRole("button", { name: "Save corrections" }).click();
  await expect(review).toBeHidden();
  await expect(page.getByText("Corrected sample railing")).toBeVisible();
  const candidate = value(await admin.from("catalogue_candidates").select("fields,original,image_path,original_image_path").eq("id", candidateId).single());
  expect(candidate.fields.colour).toBe("Pearl white");
  expect(candidate.original.fields.name).toBe("FLUTED STONE RAILING");
  expect(candidate.original_image_path).toBe(before.image_path);
  expect(candidate.image_path).not.toBe(before.image_path);
  expect(value(await admin.storage.from("product-images").download(candidate.image_path)).size).toBe(bytes.byteLength);
  await page.reload();
  await page.getByRole("button", { name: "Review", exact: true }).first().click();
  await expect(review.getByLabel("Colour", { exact: true })).toHaveValue("Pearl white");
  await expect(review.getByLabel("Category", { exact: true })).toHaveValue("Cabinet Finishes");
  await expect(review.getByRole("img", { name: "Selected product image" })).toBeVisible();
  await review.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(review).toBeHidden();
});

test("3. Bulk-approve selected products and return only active compatible products", async ({ page }) => {
  await login(page, owner);
  await expect(page.getByText("manufacturer.pdf", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Review queue/ }).click();
  await expect(page.getByRole("heading", { name: "Review queue", exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Review status" }).click();
  await page.getByRole("option", { name: "Ready for approval" }).click();
  await page.getByRole("checkbox", { name: "Select Corrected sample railing" }).check();
  await page.getByRole("button", { name: "Approve selected (1)" }).click();
  await expect(page.getByText("Selected products approved.")).toBeVisible();
  await page.getByRole("link", { name: "Products", exact: true }).click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("button", { name: "Corrected sample railing" })).toBeVisible();
  await page.getByRole("button", { name: "Corrected sample railing" }).click();
  const details = page.getByRole("complementary", { name: "Product details" });
  await expect(details.getByText("Pearl white", { exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Close product details" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const list = page.getByRole("region", { name: "Products", exact: true });
  expect((await list.boundingBox())?.width).toBe(390);
  const search = list.getByRole("searchbox", { name: "Search products" });
  await search.fill("RAIL-01");
  await list.getByRole("button", { name: "Details for Corrected sample railing" }).click();
  const mobileDetails = page.getByRole("dialog", { name: "Product details" });
  await expect(mobileDetails.getByText("Pearl white", { exact: true })).toBeVisible();
  expect((await mobileDetails.boundingBox())?.width).toBe(390);
  await mobileDetails.getByRole("button", { name: "Edit product", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit product" });
  await expect(editor.getByRole("textbox", { name: "Product name" })).toHaveValue("Corrected sample railing");
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(mobileDetails).toBeVisible();
  await mobileDetails.getByRole("button", { name: "Back to products" }).click();
  await expect(mobileDetails).toBeHidden();
  await expect(search).toHaveValue("RAIL-01");
  const products = await active(page, "?surface=cabinet");
  expect(products).toHaveLength(1);
  expect(products[0]).toMatchObject({ name: "Corrected sample railing", status: "active", compatibleSurfaces: ["cabinet"] });
  expect(await active(page, "?surface=floor")).toEqual([]);
});

test("4. Flag a duplicate SKU and block duplicate publication", async ({ page }) => {
  await login(page, owner);
  await upload(page, "duplicate.pdf");
  const review = await openReview(page, "duplicate.pdf");
  await expect(review.getByText("Matching SKU", { exact: false })).toBeVisible();
  const manual = await page.request.post("/api/products", { data: { sku: " rail-01 ", name: "Manual duplicate" } });
  expect(manual.status()).toBe(409);
  await review.getByRole("button", { name: "Approve product" }).click();
  await expect(review.getByRole("alert")).toContainText("already uses this SKU");
  await review.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Mark duplicate" }).click();
  await expect(review).toBeHidden();
  expect(await active(page)).toHaveLength(1);
});

test("5. Retry a failed extraction without duplicating candidates", async ({ page }) => {
  await login(page, owner);
  const id = await upload(page, "recovery.pdf", Buffer.from("%PDF-1.4\ntruncated body"));
  const jobCard = page.getByRole("region", { name: "Uploaded documents" }).locator("article").filter({ hasText: "recovery.pdf" });
  await expect(jobCard.getByText("Failed", { exact: true })).toBeVisible();
  const job = value(await admin.from("ingestion_jobs").select("document_id").eq("id", id).single());
  const document = value(await admin.from("catalog_documents").select("file_path").eq("id", job.document_id).single());
  value(await admin.storage.from("catalogue-sources").update(document.file_path, await readFile(path), { contentType: "application/pdf" }));
  await jobCard.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(jobCard.getByText("Ready for review")).toBeVisible();
  const repeated = await page.request.post("/api/catalogue", { data: { action: "retry", id } });
  expect(repeated.status()).toBe(409);
  const rows = value(await admin.from("catalogue_candidates").select("id").eq("document_id", job.document_id));
  expect(rows).toHaveLength(1);
  expect(await active(page)).toHaveLength(1);
});

test("6. Isolate tenant data and prevent direct access to original files and assets", async ({ page }) => {
  await login(page, other);
  expect(await active(page)).toEqual([]);
  const jobs = await page.request.get("/api/catalogue?view=jobs");
  expect((await jobs.json()).data.jobs).toEqual([]);
  const review = await page.request.get("/api/catalogue?view=review&document=" + documentId);
  expect((await review.json()).data.candidates).toEqual([]);
  expect((await page.request.get(`/api/catalogue?view=page&document=${documentId}&page=1`)).status()).toBe(404);
  const approve = await page.request.post("/api/catalogue", { data: { action: "approve", ids: [candidateId] } });
  expect(approve.status()).toBe(409);

  const document = value(await admin.from("catalog_documents").select("file_path").eq("id", documentId).single());
  const candidate = value(await admin.from("catalogue_candidates").select("image_path").eq("id", candidateId).single());
  const direct = createClient(config.url, config.anon, { auth: { persistSession: false, autoRefreshToken: false } });
  assertSuccess(await direct.auth.signInWithPassword({ email: other.email, password: other.password }));
  expect((await direct.from("catalog_documents").select("id")).error).toBeTruthy();
  for (const [bucket, path] of [["catalogue-sources", document.file_path], ["product-images", candidate.image_path]]) {
    expect((await direct.storage.from(bucket).download(path)).error).toBeTruthy();
    expect((await direct.storage.from(bucket).createSignedUrl(path, 60)).error).toBeTruthy();
    expect((await direct.storage.from(bucket).upload(vendorId + "/forbidden.pdf", new Blob(["%PDF-1.4"]), { contentType: "application/pdf" })).error).toBeTruthy();
  }
});

test("7. Approve a scanned product independently and keep an unassigned image empty", async ({ page }, testInfo) => {
  await login(page, other);
  const source = testInfo.outputPath("scan-source.pdf");
  const raster = testInfo.outputPath("scan");
  const scan = testInfo.outputPath("scan.pdf");
  const makePage = (child: React.ReactNode) => el(Document, null,
    el(PdfPage, { size: "A5", style: { padding: 30 } }, child));
  await renderToFile(makePage(el(Text, { style: { fontSize: 16 } },
    `Product: Quartz Worktop
SKU: SCAN-77
Material: Quartz
Finish: Polished`)), source);
  execFileSync("pdftoppm", ["-scale-to", "1500", "-png", "-singlefile", source, raster]);
  await renderToFile(makePage(el(Image, { src: raster + ".png", style: { width: "100%" } })), scan);
  const jobId = await upload(page, "scanned.pdf", await readFile(scan));
  const review = await openReview(page, "scanned.pdf");
  await expect(review.getByText("Local OCR", { exact: true })).toBeVisible();
  await expect(review.getByLabel("SKU", { exact: true })).toHaveValue("SCAN-77");
  await expect(review.getByText("No image selected", { exact: true })).toBeVisible();
  await review.getByRole("button", { name: "Approve product" }).click();
  await expect(review).toBeHidden();

  const job = value(await admin.from("ingestion_jobs").select("document_id").eq("id", jobId).single());
  const candidate = value(await admin.from("catalogue_candidates").select("id,product_id,preview_path")
    .eq("document_id", job.document_id).single());
  expect(candidate.preview_path).toBeTruthy();
  const again = await page.request.post("/api/catalogue", { data: { action: "approve", ids: [candidate.id] } });
  expect(again.ok()).toBe(true);
  expect(await active(page)).toHaveLength(1);
  expect(value(await admin.from("product_images").select("id").eq("product_id", candidate.product_id))).toEqual([]);
});

test("8. Bulk approve two confirmed products and leave same-PDF SKU conflicts in review", async ({ page }, testInfo) => {
  await login(page, other);
  const pdf = testInfo.outputPath("same-pdf-conflicts.pdf");
  await renderToFile(el(Document, null, el(PdfPage, { size: "A5", style: { padding: 24 } },
    el(Text, { style: { fontSize: 13 } }, [
      "Product: Concealed Hinge", "SKU: D-77",
      "Product: Cabinet Hinge", "SKU: d-77",
      "Product: Pantry Cabinet", "SKU: P-91",
      "Product: Quartz Slab", "SKU: Q-12", "Price: INR 800 per sq ft",
    ].join("\n")))), pdf);
  await upload(page, "same-pdf-conflicts.pdf", await readFile(pdf));
  const job = page.locator("article").filter({ hasText: "same-pdf-conflicts.pdf" });
  await job.getByRole("button", { name: "Review products" }).click();
  const review = page.getByRole("dialog");
  for (const name of ["Pantry Cabinet", "Quartz Slab"]) {
    await page.locator("article").filter({ hasText: name }).getByRole("button", { name: "Review", exact: true }).click();
    await review.getByRole("button", { name: "Mark reviewed" }).click();
    await expect(review).toBeHidden();
  }
  await page.locator("article").filter({ hasText: "Concealed Hinge" }).getByRole("button", { name: "Review", exact: true }).click();
  await expect(review.getByText(/Matching candidate SKU.*Cabinet Hinge/)).toBeVisible();
  await review.getByRole("button", { name: "Mark reviewed" }).click();
  await expect(review).toBeHidden();
  await page.getByRole("combobox", { name: "Review status" }).click();
  await page.getByRole("option", { name: "Ready for approval" }).click();
  for (const name of ["Pantry Cabinet", "Quartz Slab", "Concealed Hinge"]) {
    await page.getByRole("checkbox", { name: `Select ${name}` }).check();
  }
  await page.getByRole("button", { name: "Approve selected (2)" }).click();
  await expect(page.getByText("2 approved. 1 still require review.")).toBeVisible();
  expect((await active(page)).map((product: { sku: string }) => product.sku).sort()).toEqual(["P-91", "Q-12", "SCAN-77"]);
});

test("9. Search by SKU and name, filter by category and browse archived products", async ({ page }) => {
  await login(page, owner);
  await page.getByRole("link", { name: "Products", exact: true }).click();
  const search = page.getByRole("searchbox", { name: "Search products" });
  await search.fill("RAIL-01");
  await expect(page.getByRole("button", { name: "Corrected sample railing" })).toBeVisible();
  await search.fill("no match");
  await expect(page.getByRole("heading", { name: "No matching products" })).toBeVisible();
  await search.fill("sample rail");
  await expect(page.getByRole("button", { name: "Corrected sample railing" })).toBeVisible();
  await page.getByRole("combobox", { name: "Category", exact: true }).click();
  await page.getByRole("option", { name: "Cabinet Finishes", exact: true }).click();
  await page.getByRole("button", { name: "List view", exact: true }).click();
  const product = page.getByRole("row").filter({ hasText: "Corrected sample railing" });
  await expect(product).toBeVisible();
  const details = page.getByRole("complementary", { name: "Product details" });
  await product.getByRole("button", { name: "Details for Corrected sample railing" }).click();
  await details.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByText("Product archived.")).toBeVisible();
  expect(await active(page)).toEqual([]);
  await page.getByRole("combobox", { name: "Product status" }).click();
  await page.getByRole("option", { name: "Archived", exact: true }).click();
  await expect(product.getByText("Archived", { exact: true })).toBeVisible();
  await product.getByRole("button", { name: "Details for Corrected sample railing" }).click();
  await details.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(page.getByText("Product restored.")).toBeVisible();
  await page.getByRole("link", { name: "Design Studio", exact: true }).click();
  await expect(page).toHaveURL(/\/design-studio$/);
  await page.getByRole("region", { name: "Saved kitchen designs" }).getByRole("button").first().click();
  await page.getByRole("link", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Kitchen editor" })).toBeVisible();
  await page.getByLabel("Camera view").selectOption("cabinet");
  await expect(page.getByRole("region", { name: "Kitchen preview" })).toBeVisible();
});

test("10. Apply a signed showroom texture and restore it after the product is archived", async ({ page }) => {
  await login(page, owner);
  const [product] = await active(page, "?surface=cabinet&search=RAIL-01");
  expect(product).toBeDefined();
  const storagePath = vendorId + "/studio/approved-finish.jpg";
  const texture = await readFile("public/materials/walnut_veneer/albedo.jpg");
  value(await admin.storage.from("product-images").upload(storagePath, texture, { contentType: "image/jpeg" }));
  const asset = value(await admin.from("product_images").insert({
    vendor_id: vendorId, product_id: product.id, storage_path: storagePath, public_url: "",
    asset_type: "seamless_texture", asset_metadata: {
      textureStatus: "ready", surfaces: ["cabinet"], studioMaterial: { metres: [1.8, 1.8], roughness: 0.56 },
    },
  }).select("id").single());
  const [approved] = await active(page, "?surface=cabinet&productId=" + product.id);
  const signedTexture = approved.assets.find(({ id }: { id: string }) => id === asset.id);
  expect(signedTexture.url).toBeTruthy();
  expect(await (await page.request.get(signedTexture.url)).body()).toEqual(texture);

  await page.getByRole("link", { name: "Design Studio", exact: true }).click();
  await page.getByRole("region", { name: "Saved kitchen designs" }).getByRole("button").first().click();
  await page.getByRole("link", { name: /^Open / }).click();
  const canvas = page.getByRole("img", { name: "Interactive 3D kitchen" });
  await expect(canvas).toHaveAttribute("data-render-state", "ready");
  const before = await canvas.screenshot();
  const apply = page.getByRole("button", { name: "Apply Corrected sample railing", exact: true });
  await apply.click();
  const summary = page.getByRole("region", { name: "Design selection summary" });
  await expect(summary).toContainText("Corrected sample railing · SKU RAIL-01");
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();
  const saved = await canvas.screenshot();

  expect((await page.request.post("/api/catalogue", { data: { action: "archive", id: product.id } })).ok()).toBe(true);
  expect(await active(page, "?surface=cabinet&productId=" + product.id)).toEqual([]);
  value(await admin.storage.from("product-images").remove([storagePath]));
  await page.reload();
  await expect(page.getByText("No matching catalogue products for this surface.")).toBeVisible();
  await expect(apply).toHaveCount(0);
  await expect(summary).toContainText("Corrected sample railing · SKU RAIL-01");
  await expect.poll(async () => (await canvas.screenshot()).equals(saved)).toBe(true);
});
