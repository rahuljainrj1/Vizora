import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

const widths = [320, 360, 390, 430, 480, 481, 768, 1024, 1025, 1280, 1440];

test("selection and share dialog fit across responsive boundaries", async ({ page }) => {
  await page.goto("/demo/selection", { waitUntil: "domcontentloaded" });
  const share = page.getByRole("button", { name: "Share", exact: true });
  const dialog = page.getByRole("dialog", { name: "Share selection" });

  for (const width of widths) await test.step(`width ${width}px`, async () => {
    await page.setViewportSize({ width, height: width < 481 ? 550 : 900 });
    await expect(share).toBeVisible();
    await expect.poll(async () => page.evaluate(() =>
      document.documentElement.scrollWidth - window.innerWidth,
    )).toBe(0);

    // The server renders the visible trigger before its client handler hydrates.
    await expect(async () => {
      if (!(await dialog.isVisible())) {
        await share.focus();
        await page.keyboard.press("Enter");
      }
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    const link = dialog.getByRole("textbox", { name: "Selection link" });
    await expect(link).toHaveValue(/\/demo\/selection/);

    const bounds = await dialog.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.height).toBeLessThan(page.viewportSize()!.height);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(share).toBeFocused();
    await expect(share).toHaveCSS("outline-style", "none");
    await expect(share).not.toHaveCSS("box-shadow", "none");
  });
});

test("comparison exposes pressed controls, a disabled action and a keyboard scroll region", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/demo/selection");
  const toggles = page.getByRole("button", { name: /^(?:Compare|Added to compare)$/ }).and(page.locator("[aria-pressed]"));
  const action = page.getByRole("button", { name: /^Compare(?: \(\d+\))?$/ }).and(page.locator('[aria-haspopup="dialog"]'));

  await expect(action).toBeDisabled();
  const toggle = toggles.first();
  await expect(async () => {
    if (await toggle.getAttribute("aria-pressed") !== "true") await toggle.press("Space");
    await expect(toggle).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(action).toBeDisabled();

  const nextProduct = page.getByRole("button", { name: "View Olive Shaker" });
  await nextProduct.press("Enter");
  await expect(page.getByRole("heading", { name: "Olive Shaker", exact: true }).first()).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.press("Space");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  await expect(action).toBeEnabled();
  await action.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Compare products" });
  const comparison = dialog.getByRole("region", { name: "Side-by-side products" });
  await expect(comparison.getByRole("columnheader")).toHaveCount(2);
  await comparison.focus();
  await expect(comparison).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => comparison.evaluate(region => region.scrollLeft)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(action).toBeFocused();
});

test("shared controls support validation, loading and keyboard selection", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.goto("/component-test");
  const project = page.getByRole("textbox", { name: "Project name" });
  await expect(project).toHaveAccessibleDescription(/Use the customer’s project name.*Enter a project name/);
  await expect(project).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Delivery date")).toHaveAttribute("type", "date");

  const save = page.getByRole("button", { name: "Save draft" });
  await expect(async () => {
    if (await save.isEnabled()) await save.click();
    await expect(save).toBeDisabled({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await expect(save).toHaveAttribute("aria-busy", "true");

  for (const control of [page.getByRole("checkbox"), page.getByRole("switch")]) {
    await control.focus();
    await page.keyboard.press("Space");
    await expect(control).toBeChecked();
    const size = await control.boundingBox();
    expect(size?.width).toBeGreaterThanOrEqual(44);
    expect(size?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("radio", { name: "Matte" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Satin" })).toBeChecked();

  const select = page.getByRole("combobox", { name: "Availability" });
  await select.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: "In stock" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "On order" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(select).toHaveText("On order");

  await page.getByRole("tab", { name: "Details" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tabpanel", { name: "Notes" })).toBeVisible();

  const pages = page.getByRole("navigation", { name: "Result pages" });
  await expect(pages.getByRole("button", { name: "Previous" })).toBeDisabled();
  await pages.getByRole("button", { name: "Next" }).click();
  await expect(pages.getByText("Page 2")).toBeVisible();
  await expect(pages.getByRole("button", { name: "Next" })).toBeDisabled();
});

test("confirmation and menu contain focus and stay inside the mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 550 });
  await page.goto("/component-test");
  const opener = page.getByRole("button", { name: "Remove item" });
  await opener.click();
  const dialog = page.getByRole("alertdialog", { name: "Remove item?" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("alert")).toHaveText("The item could not be removed.");
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();

  const menuTrigger = page.getByRole("button", { name: "More actions" });
  await menuTrigger.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  const bounds = await menu.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(menuTrigger).toBeFocused();
});

test("shared form controls, tabs and pagination fit across viewport bands", async ({ page }) => {
  await page.goto("/component-test");
  const project = page.getByRole("textbox", { name: "Project name" });
  await expect(project).toBeVisible();

  for (const width of widths) {
    await page.setViewportSize({ width, height: 650 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await expect(project).toHaveCSS("font-size", width < 1025 ? "16px" : "15px");
    await expect(page.getByRole("navigation", { name: "Result pages" }).getByText("Page 1")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Details" })).toBeVisible();
  }
});

test("browser catalogue import fits each breakpoint and streams verified page crops",async({page})=>{
 test.skip(!existsSync("samples/02_tile-catalogue_grid.pdf"),"Local supplier PDF is unavailable");
 test.setTimeout(120000);
 const batches:number[]=[];
 let uploads=0, completions=0;
 await page.route("**/api/catalogue/client-imports",route=>route.fulfill({json:{data:{id:"sample",hash:"sample"}}}));
 await page.route("**/client-imports/sample/batches",route=>{
   const data=route.request().postDataJSON();
   batches.push(data.records.filter((r:{eligible:boolean})=>r.eligible).length);
   const urls=Array.from({length:1+data.records.flatMap((r:{files:unknown[]})=>r.files).length},(_,i)=>"/test-upload/"+i);
   return route.fulfill({json:{data:{urls}}});
 });
 await page.route("**/test-upload/*",route=>{if(batches.length===3 && route.request().url().endsWith("/12")) return route.abort(); uploads++;return route.fulfill({status:200})});
 await page.route("**/client-imports/sample/complete",route=>{completions++;return route.fulfill({json:{data:{jobId:"job"}}})});
 await page.goto("/component-test");
 await page.getByRole("button",{name:"Test catalogue upload"}).click();
 await page.getByLabel("Browse PDF files").setInputFiles("samples/02_tile-catalogue_grid.pdf");
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 const dialog=page.getByRole("dialog");
 await expect(dialog.getByRole("radio",{name:"This browser"})).toBeChecked();
 for(const width of [480,481,1024,1025]){
   await page.setViewportSize({width,height:700});
   await expect(dialog.getByRole("button",{name:"Upload and process"})).toBeInViewport();
   expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 }
 await dialog.getByRole("button",{name:"Upload and process"}).click();
 await expect(dialog.getByText("Processed",{exact:true})).toBeVisible({timeout:60000});
 expect(batches).toEqual([6,6,6,6]);
 expect(completions).toBe(1);
 expect(uploads).toBeGreaterThanOrEqual(51);
});

test("browser catalogue preview keeps images contained and links both directions", async ({ page }) => {
  await page.goto("/component-test");
  await page.getByRole("button", { name: "Test product preview" }).click();
  const preview = page.getByTestId("product-preview");
  for (const width of [480, 481, 1024, 1025]) {
    await page.setViewportSize({ width, height: 700 });
    const image = preview.getByRole("link", { name: "Open full resolution image" });
    await expect(image).toHaveAttribute("href", "/file.svg");
    await expect(image.locator("img")).toHaveCSS("object-fit", "contain");
    await expect(preview.getByText("Spare parts")).toBeVisible();
    await preview.getByRole("button", { name: /CBP 01 EC Slotted/ }).click();
    await expect(preview.getByText("Main product")).toBeVisible();
    expect(await preview.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await preview.getByRole("button", { name: /CBP-01/ }).click();
  }
});
