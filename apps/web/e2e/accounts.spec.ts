import { expect, otherPerson, test } from "./fixtures";
import { mailLink, newEmail, PASSWORD, signIn, signUp, sql } from "./helpers";

test.describe("accounts", () => {
  test("a new account must choose a plan before watching", async ({ page }) => {
    await signUp(page);
    await expect(page.getByRole("heading", { name: /Choose the plan/ })).toBeVisible();
    await page.goto("/browse");
    await expect(page).toHaveURL(/\/plans$/);
    await page.goto("/watch/spring");
    await expect(page).toHaveURL(/\/plans$/);
  });

  test("signed-out visitors are sent to sign in", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/);
  });

  test("confirming an email from the inbox", async ({ page }) => {
    const email = await signUp(page);
    await page.goto(await mailLink(email, "verify"));
    await page.getByRole("button", { name: "Confirm email" }).click();
    await expect(page.getByRole("heading", { name: "Email confirmed" })).toBeVisible();
    await page.goto("/account");
    await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
  });

  test("resetting a forgotten password", async ({ page }) => {
    const email = await signUp(page);
    await page.context().clearCookies();
    await page.goto("/forgot");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByText(/reset link is on its way/)).toBeVisible();

    const link = await mailLink(email, "reset");
    await page.goto(link);
    await page.getByLabel("New password").fill("brand-new-pass-456");
    await page.getByLabel("Type it again").fill("brand-new-pass-456");
    await page.getByRole("button", { name: "Save and sign in" }).click();
    await expect(page).toHaveURL(/\/plans$/);

    // The link works once, and the old password is gone.
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, email, PASSWORD);
    await expect(page.getByText("That email and password don't match")).toBeVisible();
  });

  test("a reset request doesn't reveal whether an account exists", async ({ page }) => {
    await page.goto("/forgot");
    await page.getByLabel("Email").fill(newEmail("nobody"));
    await page.getByRole("button", { name: "Email me a reset link" }).click();
    await expect(page.getByText(/If that email has an account/)).toBeVisible();
  });

  test("too many wrong passwords locks sign-in for a while", async ({ page }) => {
    const email = await signUp(page);
    await page.context().clearCookies();
    for (let i = 0; i < 5; i++) {
      await signIn(page, email, `wrong-${i}-password`);
      await expect(page.getByText("That email and password don't match")).toBeVisible();
    }
    await signIn(page, email, PASSWORD);
    await expect(page.getByText(/Too many tries/)).toBeVisible();
    expect((await sql("select 1 from auth_attempts where key = $1 and ok = false", [`email:${email}`])).length).toBeGreaterThanOrEqual(5);
  });

  test("signing out other devices", async ({ page: a, browser }) => {
    const email = await signUp(a);
    const b = await otherPerson(browser);
    await signIn(b, email);
    await expect(b).toHaveURL(/\/plans$/);

    await a.goto("/account");
    await a.getByRole("button", { name: "Sign out all other devices" }).click();
    await expect(a.getByRole("status")).toContainText(/signed out/i);
    await b.goto("/account");
    await expect(b).toHaveURL(/\/login/);
  });
});
