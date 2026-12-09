import { request } from "@playwright/test";
import { E2E_URL } from "./env";
import { expect, otherPerson, test } from "./fixtures";
import { newMember, sql } from "./helpers";

test.describe("TV mode", () => {
  test("the remote moves around rows, opens a film and goes back", async ({ page }) => {
    await newMember(page, "Rae");
    await page.goto("/tv");
    const focused = () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent);
    const hero = page.locator("header h1");

    // Starts on the first film; the big picture follows focus.
    await expect.poll(focused).toMatch(/, \d{4}$/);
    const first = (await focused())!;
    await expect(hero).toHaveText(first.replace(/, \d{4}$/, ""));
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    const third = (await focused())!;
    expect(third).not.toBe(first);
    await expect(hero).toHaveText(third.replace(/, \d{4}$/, ""));

    // Down a row and back up returns to the same place in the row.
    await page.keyboard.press("ArrowDown");
    await expect.poll(focused).not.toBe(third);
    await page.keyboard.press("ArrowUp");
    await expect.poll(focused).toBe(third);

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/tv\/title\//);
    await expect.poll(focused).toMatch(/Play|Resume/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/tv$/);
  });

  test("searching with the on-screen keyboard", async ({ page }) => {
    await newMember(page, "Sol");
    await page.goto("/tv/search");
    for (const k of ["S", "I", "N"]) await page.getByRole("button", { name: k, exact: true }).click();
    await expect(page.getByRole("search")).toHaveText("sin");
    const results = page.getByRole("region", { name: "Results" }).getByRole("link");
    await expect(results.first()).toHaveAccessibleName("Sintel, 2010");
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByRole("heading", { name: "All films" })).toBeVisible();
  });

  test("signing in a TV with a code from a phone", async ({ page: phone, browser }) => {
    const email = await newMember(phone, "Uma");
    const tv = await otherPerson(browser);
    await tv.goto("/tv");
    await expect(tv).toHaveURL(/\/tv\/activate$/);
    const codeBox = tv.getByLabel("Your code");
    await expect(codeBox).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const code = (await codeBox.textContent())!;

    // A wrong code is refused.
    await phone.goto("/link");
    await phone.getByLabel("Code").fill("AAAA-AAAA");
    await phone.getByRole("button", { name: "Sign in the TV" }).click();
    await expect(phone.getByText(/That code didn’t work/)).toBeVisible();

    await phone.getByLabel("Code").fill(code.toLowerCase());
    await phone.getByRole("button", { name: "Sign in the TV" }).click();
    await expect(phone.getByRole("status")).toContainText("Your TV is signing in");

    // The TV notices by itself and lands on its profile picker, then home.
    await expect(tv).toHaveURL(/\/tv\/profiles$/, { timeout: 15_000 });
    await expect(tv.getByRole("button", { name: /Uma/ })).toBeFocused();
    await tv.keyboard.press("Enter");
    await expect(tv).toHaveURL(/\/tv$/);
    await expect(tv.getByRole("link", { name: "Uma" })).toBeVisible();

    // The TV has its own session on the account, and the code can't be used twice.
    const [{ n }] = await sql<{ n: string }>("select count(*) n from sessions s join users u on u.id = s.user_id where u.email = $1", [email]);
    expect(Number(n)).toBe(2);
    await phone.goto("/link");
    await phone.getByLabel("Code").fill(code);
    await phone.getByRole("button", { name: "Sign in the TV" }).click();
    await expect(phone.getByText(/That code didn’t work/)).toBeVisible();
  });

  test("checking in without the TV's secret gets nothing", async ({ page }) => {
    await page.goto("/tv/activate");
    await expect(page.getByLabel("Your code")).toHaveText(/-/);
    // Someone who only saw the code on screen has no secret cookie, so can't sign in as the TV.
    const stranger = await request.newContext({ baseURL: E2E_URL, extraHTTPHeaders: { "x-forwarded-for": "10.1.2.3" } });
    expect(await (await stranger.get("/api/tv/link")).json()).toEqual({ status: "expired" });
    await stranger.dispose();
  });

  test("TVs that open the home page get TV mode", async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: "Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94 Safari/537.36", extraHTTPHeaders: { "x-forwarded-for": "10.9.8.7" } });
    const tv = await ctx.newPage();
    await tv.goto("/");
    await expect(tv).toHaveURL(/\/tv\/activate$/);
    await ctx.close();
  });
});
