import { randomInt } from "node:crypto";
import { test as base, type Browser } from "@playwright/test";

/** A made-up address from the documentation range, so each test has its own sign-in limits. */
export const fakeIp = () => `198.51.100.${randomInt(1, 255)}, 203.0.113.${randomInt(1, 255)}`;

/**
 * Every test's pages come from their own address, as real visitors would, so the per-address
 * limits on sign-up and sign-in don't make tests trip over each other.
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, use) => { await use({ "x-forwarded-for": fakeIp() }); },
});
export { expect } from "@playwright/test";

/** A second, separate person in the same test (own cookies, own address). */
export async function otherPerson(browser: Browser) {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": fakeIp() } });
  return context.newPage();
}
