import fs from "node:fs/promises";
import path from "node:path";
import { expect, test } from "./fixtures";
import { newMember, sql } from "./helpers";

const FILM = "sintel";

/** A tiny fake three-quality stream for one film, so the quality cap can be checked. */
async function fakeStream() {
  const dir = path.resolve(import.meta.dirname, "../../../.media-e2e", FILM, "r1");
  const rungs = [["720p", 1280, 544, 3000], ["540p", 960, 408, 1800], ["360p", 640, 272, 800]] as const;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "master.m3u8"), ["#EXTM3U", "#EXT-X-VERSION:7",
    ...rungs.flatMap(([n, w, h, k]) => [`#EXT-X-STREAM-INF:BANDWIDTH=${k * 1000},RESOLUTION=${w}x${h}`, `${n}/index.m3u8`]), ""].join("\n"));
  for (const [n] of rungs) {
    await fs.mkdir(path.join(dir, n), { recursive: true });
    await fs.writeFile(path.join(dir, n, "index.m3u8"), "#EXTM3U\n#EXT-X-ENDLIST\n");
  }
  await sql(`insert into media_assets (title_id, status, renditions, revision) values ($1, 'ready', $2, 1)
    on conflict (title_id) do update set status = 'ready', renditions = excluded.renditions, revision = 1`,
  [FILM, JSON.stringify(rungs.map(([name, width, height, k]) => ({ name, width, height, videoKbps: k, audioKbps: 128 })))]);
}

async function streamUrl(page: import("@playwright/test").Page) {
  const html = await (await page.request.get(`/watch/${FILM}`)).text();
  const m = new RegExp(`/media/${FILM}/[\\w.-]+/master\\.m3u8`).exec(html);
  if (!m) throw new Error("No stream link on the watch page");
  return m[0];
}

test.describe("plan limits", () => {
  test.beforeAll(fakeStream);

  test("Basic streams 540p at most, whatever the player asks for", async ({ page }) => {
    await newMember(page, "Cleo", "Basic");
    const master = await streamUrl(page);
    const base = master.replace(/master\.m3u8$/, "");
    const text = await (await page.request.get(master)).text();
    expect(text).toContain("540p/index.m3u8");
    expect(text).not.toContain("720p");
    expect((await page.request.get(`${base}720p/index.m3u8`)).status()).toBe(403);
    expect((await page.request.get(`${base}540p/index.m3u8`)).status()).toBe(200);
    // Raising the cap in the link breaks its signature.
    expect((await page.request.get(master.replace(".540.", ".720."))).status()).toBe(403);
  });

  test("Standard gets HD", async ({ page }) => {
    await newMember(page, "Dev", "Standard");
    const text = await (await page.request.get(await streamUrl(page))).text();
    expect(text).toContain("720p/index.m3u8");
  });

  test("one screen at a time on Basic", async ({ page }) => {
    await newMember(page, "Eve", "Basic");
    const post = (deviceId: string, extra = {}) => page.request.post("/api/playing", { data: { deviceId, titleId: FILM, ...extra } });
    expect((await post("device-one-tv")).status()).toBe(200);
    const blocked = await post("device-two-phone");
    expect(blocked.status()).toBe(409);
    expect(await blocked.json()).toMatchObject({ screens: 1, watching: [{ profile: "Eve", title: "Sintel" }] });
    await post("device-one-tv", { stop: true });
    expect((await post("device-two-phone")).status()).toBe(200);
  });

  test("profiles over the plan's limit are paused", async ({ page }) => {
    const email = await newMember(page, "Fay", "Basic");
    const [{ id }] = await sql<{ id: string }>("select id from users where email = $1", [email]);
    await sql("insert into profiles (user_id, name, created_at) values ($1, 'Gus', now() + interval '1 min'), ($1, 'Hal', now() + interval '2 min')", [id]);
    await page.goto("/profiles");
    await expect(page.getByLabel("Paused on your plan")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Add profile" })).toHaveCount(0);
    await page.getByRole("button", { name: /Hal/ }).click();
    await expect(page).toHaveURL(/locked=2/);
    await expect(page.getByRole("status")).toContainText("Your plan includes 2 profiles");
  });
});
