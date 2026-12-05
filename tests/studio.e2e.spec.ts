import { expect, test, type Page } from "@playwright/test";
import { approvedProduct, materialId, photographOnly, productId, variantId } from "./studio-fixtures";

const canvas = (page: Page) => page.getByRole("img", { name: "Interactive 3D kitchen" });
const renderAlert = (page: Page) => page.getByRole("region", { name: "Kitchen preview" }).getByRole("alert");
const ready = async (page: Page) => {
  await expect(canvas(page)).toHaveAttribute("data-render-state", "ready");
  await expect(page.getByText("Loading kitchen finishes…")).toHaveCount(0);
};

async function select(page: Page, surface: string, finish: RegExp) {
  await page.getByRole("button", { name: surface, exact: true }).click();
  await page.getByRole("button", { name: "Demo finishes", exact: true }).click();
  await page.getByRole("radio", { name: finish }).check();
  await ready(page);
}

test("changes surfaces independently, compares finishes, and restores a saved kitchen", async ({ page }) => {
  await page.goto("/studio-test");
  await ready(page);
  const initialCanvas = await canvas(page).elementHandle();
  await select(page, "Cabinets", /^Walnut/);
  await select(page, "Worktop", /^White marble/);
  await select(page, "Backsplash", /^White square tile/);
  await page.getByLabel("Lighting").selectOption("warm");
  await page.getByLabel("Camera view").selectOption("worktop");
  expect(await initialCanvas!.evaluate((element) => element === document.querySelector("canvas"))).toBe(true);
  await page.getByRole("button", { name: "Compare" }).click();
  await select(page, "Cabinets", /^Soft sage/);
  const summary = page.getByRole("region", { name: "Design selection summary" });
  await expect(summary).toContainText("Soft sage");
  await page.getByRole("button", { name: "View original finishes" }).click();
  await expect(page.getByText("Original finishes", { exact: true })).toBeVisible();
  await expect(summary).toContainText("Walnut");
  await expect(canvas(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Restore original finishes" }).click();
  await expect(page.getByRole("radio", { name: /^Walnut/ })).toBeChecked();
  await expect(canvas(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();
  await page.reload();
  await ready(page);
  await page.getByRole("button", { name: "Demo finishes", exact: true }).click();
  await expect(page.getByRole("radio", { name: /^Walnut/ })).toBeChecked();
  await page.getByRole("button", { name: "Worktop" }).click();
  await expect(page.getByRole("radio", { name: /^White marble/ })).toBeChecked();
  await page.getByRole("button", { name: "Backsplash" }).click();
  await expect(page.getByRole("radio", { name: /^White square tile/ })).toBeChecked();
  await expect(page.getByLabel("Camera view")).toHaveValue("worktop");
  await expect(page.getByLabel("Lighting")).toHaveValue("warm");
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByLabel("Camera view")).toHaveValue("main");
});

test("reports a texture load failure and retries on the same canvas", async ({ page }) => {
  await page.route("**/materials/walnut_veneer/normal.jpg", (route) => route.abort());
  await page.goto("/studio-test");
  await ready(page);
  await page.getByRole("button", { name: "Demo finishes", exact: true }).click();
  await page.getByRole("radio", { name: /^Walnut/ }).check();
  await expect(renderAlert(page)).toContainText("Couldn’t load Walnut");
  await page.unroute("**/materials/walnut_veneer/normal.jpg");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await ready(page);
  await expect(renderAlert(page)).toHaveCount(0);
});

const worktopProduct = {
  ...approvedProduct,
  id: "406de153-ad3d-4978-9fb5-c1476fe8f274",
  name: "Fixture quartz",
  sku: "TOP-101",
  compatibleSurfaces: ["countertop", "backsplash"],
  assets: [{
    ...approvedProduct.assets[0],
    id: "5785eaf1-bb37-4600-943e-18c91a4967b2",
    asset_metadata: { ...approvedProduct.assets[0].asset_metadata, surfaces: ["countertop", "backsplash"] },
    url: "/materials/Marble012/albedo.jpg",
  }],
};

test("browses and applies catalogue finishes independently, then saves original assets and references", async ({ page }) => {
  let archived = false;
  let edited = false;
  let rejectCabinet = false;
  await page.route("**/api/catalogue/active?**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const cabinetProduct = edited ? { ...approvedProduct, name: "Renamed product", sku: "UPDATED",
      assets: [{ ...approvedProduct.assets[0], url: "/materials/Marble012/albedo.jpg" }] } : approvedProduct;
    const products = (params.get("surface") === "cabinet"
      ? [...(archived ? [] : [cabinetProduct]), photographOnly]
      : [worktopProduct]).filter(product =>
        (!params.has("productId") || params.get("productId") === product.id) &&
        (!params.has("search") || product.sku?.includes(params.get("search")!)));
    if (rejectCabinet && params.get("productId") === productId) products.splice(0, products.length, worktopProduct);
    return route.fulfill({ json: { data: { products, count: products.length, categories: [] } } });
  });
  await page.goto("/studio-test");
  await ready(page);
  const image = canvas(page);
  const initialFrame = await image.screenshot();
  const summary = page.getByRole("region", { name: "Design selection summary" });
  await expect(page.getByText("Unavailable in 3D. Requires texture preparation.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Apply Fixture photo-only panel/ })).toHaveCount(0);
  await expect.poll(async () => (await image.screenshot()).equals(initialFrame)).toBe(true);

  await page.getByLabel("Search catalogue").fill("TEST-042");
  await expect(page.getByText("Fixture photo-only panel", { exact: true })).toHaveCount(0);
  const applyCabinet = page.getByRole("button", { name: /Apply Fixture veneered panel/ });
  rejectCabinet = true;
  await applyCabinet.click();
  await expect(page.getByRole("alert").filter({ hasText: "no longer available" })).toBeVisible();
  await expect(summary).toContainText("Natural oak");
  rejectCabinet = false;
  await applyCabinet.click();
  await expect(summary).toContainText("Fixture veneered panel · Fixture variant · SKU TEST-042");
  await ready(page);
  await expect.poll(async () => (await image.screenshot()).equals(initialFrame)).toBe(false);

  for (const surface of ["Worktop", "Backsplash"]) {
    await page.getByRole("button", { name: surface, exact: true }).click();
    await expect(applyCabinet).toHaveCount(0);
    await page.getByRole("button", { name: /Apply Fixture quartz/ }).click();
    await expect(summary.getByText(/SKU TOP-101/)).toHaveCount(surface === "Worktop" ? 1 : 2);
    await ready(page);
  }
  await expect(summary).toContainText("SKU TEST-042");
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();
  const finalFrame = await image.screenshot();
  expect(await page.evaluate(() =>
    JSON.parse(localStorage.getItem("vizora:design-studio:v1:visual-fixture")!)[0].catalogue.cabinet,
  )).toMatchObject({ productId, variantId, materialId, snapshot: {
    designId: "oak-island", surfaceId: "cabinet", selectedAt: expect.any(String),
    name: "Fixture veneered panel", sku: "TEST-042",
  } });

  edited = true;
  await page.reload();
  await ready(page);
  await expect(page.getByText("Renamed product", { exact: true })).toBeVisible();
  await expect(summary).toContainText("SKU TEST-042");
  await expect(summary.getByText(/SKU TOP-101/)).toHaveCount(2);
  await expect.poll(async () => (await image.screenshot()).equals(finalFrame)).toBe(true);

  archived = true;
  await page.reload();
  await ready(page);
  await expect(page.getByText("Fixture photo-only panel", { exact: true })).toBeVisible();
  await expect(applyCabinet).toHaveCount(0);
  await expect(summary).toContainText("SKU TEST-042");
  await expect(renderAlert(page)).toHaveCount(0);
  await expect.poll(async () => (await image.screenshot()).equals(finalFrame)).toBe(true);
  await page.getByRole("button", { name: "Clear Cabinets selection" }).click();
  await expect(summary).toContainText("Natural oak");
  await expect(summary).not.toContainText("SKU TEST-042");
  await ready(page);
  await expect.poll(async () => (await image.screenshot()).equals(finalFrame)).toBe(false);

  const newBrowser = await page.context().browser()!.newContext();
  try {
    const fresh = await newBrowser.newPage();
    await fresh.route("**/api/catalogue/active?**", (route) =>
      route.fulfill({ json: { data: { products: [photographOnly], count: 1, categories: [] } } }));
    await fresh.goto(new URL("/studio-test", page.url()).href);
    await expect(fresh.getByText("Fixture photo-only panel", { exact: true })).toBeVisible();
    await expect(fresh.getByRole("button", { name: /Apply Fixture veneered panel/ })).toHaveCount(0);
  } finally {
    await newBrowser.close();
  }
});

test("camera and lighting presets update the rendered frame", async ({ page }) => {
  await page.goto("/studio-test");
  await ready(page);
  const image = canvas(page);
  const original = await image.screenshot();
  let previous = original;
  for (const view of ["front", "cabinet", "worktop", "backsplash"]) {
    await page.getByLabel("Camera view").selectOption(view);
    await expect.poll(async () => (await image.screenshot()).equals(previous)).toBe(false);
    previous = await image.screenshot();
  }
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect.poll(async () => (await image.screenshot()).equals(original)).toBe(true);
  await page.getByLabel("Lighting").selectOption("showroom");
  await expect.poll(async () => (await image.screenshot()).equals(original)).toBe(false);
  await page.getByRole("button", { name: "Demo finishes", exact: true }).click();
  await expect(page.getByRole("radio", { name: /^Natural oak/ })).toBeChecked();
});

test("nine kitchen visual references", async ({ page }) => {
  const capture = async (name: string) => {
    await ready(page);
    await expect(canvas(page)).toHaveScreenshot(`${name}.png`, {
      animations: "disabled",
      maxDiffPixelRatio: 0.015,
    });
  };
  await page.goto("/studio-test");
  await capture("01-default");
  await select(page, "Floor", /^Timber planks/);
  await capture("02-natural-oak");
  await select(page, "Cabinets", /^Walnut/);
  await capture("03-walnut");
  await select(page, "Floor", /^Warm stone tile/);
  await select(page, "Cabinets", /^Natural oak/);
  await select(page, "Worktop", /^White marble/);
  await capture("04-white-marble");
  await select(page, "Worktop", /^Dark marble/);
  await capture("05-dark-stone");
  await select(page, "Worktop", /^Ivory stone/);
  await select(page, "Backsplash", /^White square tile/);
  await capture("06-white-tile");
  await select(page, "Cabinets", /^Walnut/);
  await select(page, "Worktop", /^White marble/);
  await select(page, "Floor", /^Timber planks/);
  await page.getByLabel("Lighting").selectOption("showroom");
  await capture("07-combined");
  await page.getByLabel("Lighting").selectOption("warm");
  await capture("08-warm");
  await page.getByLabel("Lighting").selectOption("daylight");
  await capture("09-daylight");
});

test("renders a saved photo layout and keeps it when a finish changes", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "vizora:design-studio:v1:visual-fixture";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, JSON.stringify([{
      id: "oak-island", name: "Photographed kitchen", layout: "photos",
      cabinet: "sage", worktop: "quartz", backsplash: "marble", floor: "limestone",
      room: {
        width: 4, depth: 3, height: 2.6,
        parts: [
          { kind: "wall", x: 0, y: 0, z: -1.45, width: 4, height: 2.6, depth: 0.1 },
          { kind: "wall", x: 1.94, y: 0, z: 0, width: 0.12, height: 1.02, depth: 3 },
          { kind: "window", x: 1.94, y: 1.02, z: 0, width: 0.06, height: 1.2, depth: 3 },
          { kind: "cabinet", x: 1.55, y: 0, z: 0, width: 0.65, height: 0.9, depth: 1.6 },
          { kind: "cabinet", x: 0, y: 0, z: 0.45, width: 1.6, height: 0.9, depth: 0.75 },
          { kind: "worktop", x: 0, y: 0.9, z: 0.45, width: 1.72, height: 0.04, depth: 0.83 },
          { kind: "cabinet", x: 0, y: 0, z: -1.05, width: 2, height: 0.9, depth: 0.65 },
          { kind: "worktop", x: 0, y: 0.9, z: -1.05, width: 2, height: 0.04, depth: 0.7 },
        ],
      },
    }]));
  });

  await page.goto("/studio-test");
  await ready(page);
  await expect(page.getByText("Generated from photos · Approximate dimensions")).toBeVisible();
  await expect(page.getByRole("region", { name: "Design selection summary" })).toContainText("Soft sage");
  await select(page, "Cabinets", /^Walnut/);
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();
  await page.reload();
  await ready(page);
  await expect(page.getByText("Generated from photos · Approximate dimensions")).toBeVisible();
  await expect(page.getByRole("region", { name: "Design selection summary" })).toContainText("Walnut");
});
