import { expect, test } from "@playwright/test";
import { responsiveProfiles } from "./responsive-profiles";

test("captures selection and overlays across the viewport matrix", async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto("/demo/selection", { waitUntil: "domcontentloaded" });
  const share = page.getByRole("button", { name: "Share", exact: true });
  const dialog = page.getByRole("dialog", { name: "Share selection" });
  await expect(share).toBeVisible();

  for (const { name, width, height } of responsiveProfiles) {
    await test.step(`selection at ${width}px`, async () => {
      await page.setViewportSize({ width, height });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
      await page.screenshot({ path: info.outputPath(`${name}-selection.png`), animations: "disabled" });
      await expect(async () => {
        if (!(await dialog.isVisible())) await share.click();
        await expect(dialog).toBeVisible({ timeout: 1000 });
      }).toPass({ timeout: 15_000 });
      const bounds = await dialog.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.width + bounds!.x).toBeLessThanOrEqual(width);
      expect(bounds!.height + bounds!.y).toBeLessThanOrEqual(height);
      await page.screenshot({ path: info.outputPath(`${name}-share-dialog.png`), animations: "disabled" });
      await page.keyboard.press("Escape");
      await expect(share).toBeFocused();
    });
  }

  await page.goto("/component-test", { waitUntil: "domcontentloaded" });
  const opener = page.getByRole("button", { name: "Remove item" });
  const confirmation = page.getByRole("alertdialog", { name: "Remove item?" });
  for (const { name, width, height } of responsiveProfiles) {
    await test.step(`confirmation at ${width}px`, async () => {
      await page.setViewportSize({ width, height });
      await expect(async () => {
        if (!(await confirmation.isVisible())) await opener.click();
        await expect(confirmation).toBeVisible({ timeout: 1000 });
      }).toPass({ timeout: 15_000 });
      await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.screenshot({ path: info.outputPath(`${name}-confirmation.png`), animations: "disabled" });
      await page.keyboard.press("Escape");
      await expect(opener).toBeFocused();
    });
  }
});

test("measures public selection usability on throttled 4G", async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false, latency: 80, downloadThroughput: 10_000_000 / 8, uploadThroughput: 2_000_000 / 8,
  });
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });

  await page.goto("/demo/selection", { waitUntil: "domcontentloaded" });
  const share = page.getByRole("button", { name: "Share", exact: true });
  const dialog = page.getByRole("dialog", { name: "Share selection" });
  await expect(async () => {
    if (!(await dialog.isVisible())) await share.click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  const result = await page.evaluate(() => {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
    const images = (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
      .filter((entry) => entry.initiatorType === "img")
      .map((entry) => ({
        path: new URL(entry.name).pathname, transferBytes: entry.transferSize, endMs: Math.round(entry.responseEnd),
      }));
    return {
      documentResponseMs: Math.round(navigation.responseStart),
      domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
      shareUsableMs: Math.round(performance.now()),
      images,
    };
  });
  console.log(JSON.stringify(result));
  await info.attach("public-selection-timing", { body: JSON.stringify(result, null, 2), contentType: "application/json" });
});

test("anonymous workspace requests redirect to login with their original destination", async ({ request, baseURL }) => {
  for (const path of [
    "/dashboard", "/catalogue?tab=documents", "/products/manage",
    "/sessions", "/sessions/create", "/estimates", "/design-studio",
    "/settings", "/onboarding", "/team/invite",
  ]) {
    await test.step(path, async () => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      const location = new URL(response.headers().location, baseURL);
      expect(location.pathname).toBe("/login");
      expect(location.searchParams.get("next")).toBe(path);
      expect(response.headers()["cache-control"]).toContain("no-store");
    });
  }
});
