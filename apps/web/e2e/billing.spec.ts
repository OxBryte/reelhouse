import { expect, test } from "./fixtures";
import { addProfile, newMember, signUp, sql, subscribe } from "./helpers";

test.describe("plans and billing", () => {
  test("a trial, an upgrade, a renewal, a declined card, and cancelling", async ({ page }) => {
    await newMember(page, "Ana", "Basic");

    await page.goto("/plans");
    await page.getByRole("radio", { name: /^Premium/ }).click();
    await page.getByRole("button", { name: "Switch to Premium" }).click();
    await expect(page.getByRole("status")).toContainText("trial carries on");

    await page.goto("/account/billing");
    await expect(page.getByText("Free trial", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Renew now" }).click();
    await expect(page.getByRole("status")).toContainText("Renewed");
    await expect(page.getByRole("row", { name: /Premium.*Paid.*\$16\.99/ })).toBeVisible();

    await page.getByRole("button", { name: "Renew with a declined card" }).click();
    await expect(page.getByText("Payment failed", { exact: true })).toBeVisible();
    await expect(page.getByText("Payment due")).toBeVisible();
    await page.getByRole("button", { name: "Retry payment" }).click();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Cancel plan" }).click();
    await page.getByRole("button", { name: "Yes, cancel" }).click();
    await expect(page.getByRole("button", { name: "Keep my plan" })).toBeVisible();

    // Jump to the end of the paid month: the plan ends and the catalogue closes.
    await page.getByRole("button", { name: "Renew now" }).click();
    await expect(page.getByText("Ended", { exact: true })).toBeVisible();
    await page.goto("/browse");
    await expect(page).toHaveURL(/\/plans$/);
    await expect(page.getByText("Your last plan has ended")).toBeVisible();
    // No second free trial.
    await expect(page.getByRole("button", { name: /Continue with/ })).toBeVisible();
  });

  test("cancelling then changing your mind", async ({ page }) => {
    await newMember(page, "Ben");
    await page.goto("/account/billing");
    await page.getByRole("button", { name: "Cancel plan" }).click();
    await page.getByRole("button", { name: "Yes, cancel" }).click();
    await page.getByRole("button", { name: "Keep my plan" }).click();
    await expect(page.getByRole("status")).toContainText("Welcome back");
    await expect(page.getByRole("button", { name: "Cancel plan" })).toBeVisible();
  });

  test("leaving the checkout charges nothing", async ({ page }) => {
    await signUp(page);
    await page.getByRole("button", { name: /free trial/ }).click();
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page.getByText("Checkout was cancelled")).toBeVisible();
    await page.goto("/browse");
    await expect(page).toHaveURL(/\/plans$/);
  });

  test("admins can watch without a plan", async ({ page }) => {
    const email = await signUp(page);
    await sql("update users set role = 'admin' where email = $1", [email]);
    await page.goto("/profiles");
    await addProfile(page, "Boss");
    await expect(page).toHaveURL(/\/browse/);
    // The Studio link sits in the account menu, which opens on hover.
    await expect(page.locator('a[href="/studio"]')).toBeAttached();
  });

  test("subscribing goes through the checkout page", async ({ page }) => {
    await signUp(page);
    await subscribe(page, "Basic");
    await expect(page.getByText("You’re in.")).toBeVisible();
  });
});
