import { expect, type Page } from "@playwright/test";

export async function signIn(page: Page, email: string, password: string, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`, { waitUntil: "domcontentloaded" });

  // The SSR form can appear before controlled inputs and their handlers are hydrated.
  // Confirm the existing password toggle can respond before entering credentials.
  const reveal = page.getByRole("button", { name: "Show", exact: true });
  const conceal = page.getByRole("button", { name: "Hide", exact: true });
  await expect(async () => {
    if (!(await conceal.isVisible())) await reveal.click();
    await expect(conceal).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
  await conceal.click();

  await page.getByLabel("Work email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new URL(next, page.url()).href);
}
