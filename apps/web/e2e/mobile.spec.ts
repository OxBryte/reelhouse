import { expect, test } from "./fixtures";
import { newMember } from "./helpers";

test("the home page and a film page work on a phone", async ({ page }) => {
  await newMember(page, "Quinn");
  // On phones the main links move to a tab bar at the bottom.
  const tabs = page.getByRole("navigation", { name: "Main" });
  await expect(tabs).toBeVisible();
  const box = await tabs.boundingBox();
  expect(box!.y).toBeGreaterThan(page.viewportSize()!.height / 2);

  await page.goto("/title/sprite-fright");
  await expect(page.getByRole("heading", { name: "Sprite Fright" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Play/ })).toBeVisible();
  // Nothing should be wider than the screen.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
