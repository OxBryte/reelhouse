import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { newMember } from "./helpers";

/** Rates the open film and waits until the rating is saved, not just shown. */
async function rate(page: Page, label: "Love this" | "I like this" | "Not for me") {
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await page.getByRole("button", { name: label }).click();
  await saved;
  await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true");
}

test("ratings turn the home page personal", async ({ page }) => {
  await newMember(page, "Nia");
  await expect(page.getByRole("heading", { name: "Popular on Reelhouse" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Top picks/ })).toHaveCount(0);

  await page.goto("/title/night-of-the-living-dead");
  await rate(page, "Love this");

  await page.goto("/browse");
  await expect(page.getByRole("heading", { name: "Top picks for Nia" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Because you loved Night of the Living Dead" })).toBeVisible();

  // A film like the one they loved shows a strong match and says why.
  await page.goto("/title/carnival-of-souls");
  await expect(page.getByText(/\d+% match/)).toBeVisible();
  const match = Number((await page.getByText(/\d+% match/).first().textContent())!.match(/\d+/)![0]);
  expect(match).toBeGreaterThan(60);
  await expect(page.getByText("Because you loved Night of the Living Dead")).toBeVisible();
});

test("films rated “not for me” drop out of the picks", async ({ page }) => {
  await newMember(page, "Oli");
  await page.goto("/title/big-buck-bunny");
  await rate(page, "Not for me");
  await page.goto("/browse");
  const picks = page.locator("section", { has: page.getByRole("heading", { name: /Top picks|Popular on/ }) });
  await expect(picks.locator('a[href="/title/big-buck-bunny"]')).toHaveCount(0);
});
