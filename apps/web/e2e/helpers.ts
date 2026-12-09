import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import pg from "pg";
import { E2E_DB } from "./env";

let pool: pg.Pool | null = null;
/** Direct access to the test database, for setup that has no page (making an admin, reading mail). */
export async function sql<T extends pg.QueryResultRow = Record<string, unknown>>(text: string, values: unknown[] = []) {
  pool ??= new pg.Pool({ connectionString: E2E_DB, max: 2 });
  return (await pool.query<T>(text, values)).rows;
}

export const PASSWORD = "e2e-password-123";
/** A fresh address per test, so tests never share an account. */
export const newEmail = (tag = "viewer") => `${tag}-${randomUUID().slice(0, 8)}@e2e.test`;

export async function signUp(page: Page, email = newEmail(), password = PASSWORD) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/plans$/);
  return email;
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** From /plans: picks a plan and goes through the demo checkout. */
export async function subscribe(page: Page, plan: "Basic" | "Standard" | "Premium" = "Standard") {
  await page.goto("/plans");
  await page.getByRole("radio", { name: new RegExp(`^${plan}`) }).click();
  await page.getByRole("button", { name: /free trial|Continue with/ }).click();
  await expect(page).toHaveURL(/\/billing\/checkout\//);
  await page.getByRole("button", { name: /Start free trial|Pay / }).click();
  await expect(page).toHaveURL(/\/profiles\?welcome=1/);
}

/** Makes the first profile on a new account and opens it. */
export async function addProfile(page: Page, name: string) {
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Add profile" }).click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page).toHaveURL(/\/browse/);
}

/** Sign up, subscribe and land on the home page with one profile. */
export async function newMember(page: Page, name = "Tester", plan: "Basic" | "Standard" | "Premium" = "Standard") {
  const email = await signUp(page);
  await subscribe(page, plan);
  await addProfile(page, name);
  return email;
}

/** The first link in the newest email of a kind sent to this address. */
export async function mailLink(to: string, kind: string) {
  await expect.poll(async () => (await sql("select 1 from outbox where \"to\" = $1 and kind = $2", [to, kind])).length).toBeGreaterThan(0);
  const [row] = await sql<{ text: string }>("select text from outbox where \"to\" = $1 and kind = $2 order by created_at desc limit 1", [to, kind]);
  const link = /https?:\/\/\S+/.exec(row.text)?.[0];
  if (!link) throw new Error(`No link in the ${kind} email`);
  return new URL(link).pathname + new URL(link).search;
}

export async function makeAdmin(email: string) {
  await sql("update users set role = 'admin' where email = $1", [email]);
}
