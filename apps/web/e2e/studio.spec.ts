import { expect, test } from "./fixtures";
import { makeAdmin, newMember } from "./helpers";

test("the studio is hidden from viewers and open to admins", async ({ page }) => {
  const email = await newMember(page, "Pat");
  const res = await page.goto("/studio");
  expect(res?.status()).toBe(404);

  await makeAdmin(email);
  await page.goto("/studio/members");
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(page.getByRole("cell", { name: email })).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
});
