import { expect, otherPerson, test } from "./fixtures";
import { newMember, sql } from "./helpers";

test.describe("watch parties", () => {
  test("host and guest watch together", async ({ page: host, browser }) => {
    await newMember(host, "Hana");
    const guest = await otherPerson(browser);
    await newMember(guest, "Gio");

    await host.goto("/title/spring");
    await host.getByRole("button", { name: "Watch together" }).click();
    await expect(host).toHaveURL(/\/party\/[A-Z2-9]{8}$/);
    const link = new URL(host.url()).pathname;
    await expect(host.getByText("Party code")).toBeVisible();

    await guest.goto(link);
    const hostChat = host.getByRole("list", { name: "Chat" });
    await expect(hostChat).toContainText("Gio joined");
    await expect(host.getByRole("list", { name: "People here" })).toContainText("Gio");

    // Only the host has the remote to begin with.
    await expect(guest.getByRole("button", { name: "Play for everyone" })).toBeDisabled();
    await host.getByRole("button", { name: "Play for everyone" }).click();
    await expect(guest.getByRole("button", { name: "Pause for everyone" })).toBeVisible();
    await expect(guest.getByRole("status")).toContainText("Hana pressed play");

    await guest.getByLabel("Message").fill("this is beautiful");
    await guest.getByRole("button", { name: "Send" }).click();
    await expect(hostChat).toContainText("this is beautiful");

    // Hand over the remote; now the guest can pause for both.
    // The box follows the server, so click and wait rather than expect an instant change.
    await host.getByLabel("Everyone can play and pause").click();
    await expect(host.getByLabel("Everyone can play and pause")).toBeChecked();
    await expect(guest.getByRole("list", { name: "Chat" })).toContainText("Hana gave everyone the remote");
    await guest.getByRole("button", { name: "Pause for everyone" }).click();
    await expect(host.getByRole("button", { name: "Play for everyone" })).toBeVisible();
    await expect(host.getByRole("status")).toContainText("Gio paused");

    await host.getByRole("button", { name: "End party" }).click();
    await host.getByRole("button", { name: "End for everyone" }).click();
    await expect(guest.getByRole("heading", { name: "The party’s over" })).toBeVisible();
    await guest.reload();
    await expect(guest.getByRole("heading", { name: "This party is over" })).toBeVisible();
  });

  test("the server refuses control from someone without the remote", async ({ page: host, browser }) => {
    await newMember(host, "Ida");
    await host.goto("/title/charge");
    await host.getByRole("button", { name: "Watch together" }).click();
    await expect(host).toHaveURL(/\/party\//);
    const code = new URL(host.url()).pathname.split("/").at(-1);

    const guest = await otherPerson(browser);
    await newMember(guest, "Jon");
    await guest.goto(`/party/${code}`);
    const r = await guest.request.post(`/api/party/${code}`, { data: { type: "pause", position: 10 } });
    expect(r.status()).toBe(403);
    const bad = await guest.request.post(`/api/party/${code}`, { data: { type: "react", emoji: "<b>" } });
    expect(bad.status()).toBe(400);
  });

  test("strangers can't read a party they haven't joined", async ({ page: host, browser }) => {
    await newMember(host, "Kai");
    await host.goto("/title/charge");
    await host.getByRole("button", { name: "Watch together" }).click();
    await expect(host).toHaveURL(/\/party\//);
    const code = new URL(host.url()).pathname.split("/").at(-1);
    const stranger = await otherPerson(browser);
    await newMember(stranger, "Lee");
    expect((await stranger.request.post(`/api/party/${code}`, { data: { type: "chat", body: "hi" } })).status()).toBe(403);
  });

  test("kids profiles stay out of parties", async ({ page: host, browser }) => {
    await newMember(host, "Max");
    await host.goto("/title/spring");
    await host.getByRole("button", { name: "Watch together" }).click();
    await expect(host).toHaveURL(/\/party\//);
    const link = new URL(host.url()).pathname;

    const parent = await otherPerson(browser);
    const email = await newMember(parent, "Parent");
    const [{ id }] = await sql<{ id: string }>("select id from users where email = $1", [email]);
    await sql("insert into profiles (user_id, name, kids) values ($1, 'Kiddo', true)", [id]);
    await parent.goto("/profiles");
    await parent.getByRole("button", { name: /Kiddo/ }).click();
    await expect(parent).toHaveURL(/\/browse/);
    await parent.goto(link);
    await expect(parent.getByRole("heading", { name: "Not on a kids profile" })).toBeVisible();
  });
});
