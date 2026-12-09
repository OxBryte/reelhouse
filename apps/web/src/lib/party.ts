import "server-only";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getFilm } from "@reelhouse/core/catalog";
import { controller, isHere, isPartyCode, PRESENCE_MS, type PartyMember } from "@reelhouse/core/party";
import { partyCode } from "@reelhouse/core/party";
import { PARTY_CHANNEL } from "@reelhouse/db";
import { Listener } from "@reelhouse/db/listen";
import { parties, partyMembers, partyMessages, profiles, type PartyMessageKind } from "@reelhouse/db/schema";
import { db } from "@/db";

export type Party = typeof parties.$inferSelect;

// ---------------------------------------------------------------- what clients see

export type WireState = { playing: boolean; position: number; stateAt: number; rev: number; anyoneControls: boolean; by?: string };
export type WireMember = { profileId: string; name: string; avatar: number; here: boolean; host: boolean; remote: boolean };
export type WireMessage = { id: string; kind: PartyMessageKind; body: string; name: string | null; avatar: number | null; profileId: string | null; at: number | null; createdAt: number };

export type PartyEvent =
  | { type: "state"; state: WireState }
  | { type: "members"; members: WireMember[] }
  | { type: "message"; message: WireMessage }
  | { type: "ended" };

export const wireState = (p: Party, by?: string): WireState => ({
  playing: p.playing, position: p.position, stateAt: p.stateAt.getTime(), rev: p.rev, anyoneControls: p.anyoneControls, ...(by ? { by } : {}),
});

// ---------------------------------------------------------------- realtime

const hub = globalThis as unknown as { partyListener?: Listener };
const listener = (hub.partyListener ??= new Listener(PARTY_CHANNEL, process.env.DATABASE_URL, (p) => String(p.partyId)));

export function subscribe(partyId: string, fn: (e: PartyEvent) => void) {
  return listener.subscribe(partyId, (p) => fn(p as unknown as PartyEvent));
}

/** Sends to everyone in the party, on every server process. */
export async function publish(partyId: string, event: PartyEvent) {
  await db.execute(sql`select pg_notify(${PARTY_CHANNEL}, ${JSON.stringify({ partyId, ...event })})`);
}

// ---------------------------------------------------------------- loading

export async function findParty(code: string) {
  if (!isPartyCode(code)) return null;
  const [p] = await db.select().from(parties).where(eq(parties.code, code));
  return p ?? null;
}

async function memberRows(partyId: string) {
  return db.select({ m: partyMembers, name: profiles.name, avatar: profiles.avatar })
    .from(partyMembers).innerJoin(profiles, eq(profiles.id, partyMembers.profileId))
    .where(eq(partyMembers.partyId, partyId)).orderBy(asc(partyMembers.joinedAt));
}

const asMember = (m: typeof partyMembers.$inferSelect): PartyMember => ({
  profileId: m.profileId, joinedAt: m.joinedAt.getTime(), lastSeenAt: m.lastSeenAt.getTime(), leftAt: m.leftAt?.getTime() ?? null,
});

export async function getMembers(party: Party): Promise<WireMember[]> {
  const rows = await memberRows(party.id);
  const now = Date.now();
  const remote = controller(party.hostProfileId, rows.map((r) => asMember(r.m)), now);
  return rows.filter((r) => r.m.leftAt == null).map((r) => ({
    profileId: r.m.profileId, name: r.name, avatar: r.avatar, here: isHere(asMember(r.m), now),
    host: r.m.profileId === party.hostProfileId, remote: r.m.profileId === remote,
  }));
}

export async function membersForControl(partyId: string): Promise<PartyMember[]> {
  return (await memberRows(partyId)).map((r) => asMember(r.m));
}

export async function getMessages(partyId: string, limit = 60): Promise<WireMessage[]> {
  const rows = await db.select({ msg: partyMessages, name: profiles.name, avatar: profiles.avatar })
    .from(partyMessages).leftJoin(profiles, eq(profiles.id, partyMessages.profileId))
    .where(and(eq(partyMessages.partyId, partyId), sql`${partyMessages.kind} <> 'reaction'`))
    .orderBy(desc(partyMessages.createdAt)).limit(limit);
  return rows.reverse().map(({ msg, name, avatar }) => toWire(msg, name, avatar));
}

const toWire = (m: typeof partyMessages.$inferSelect, name: string | null, avatar: number | null): WireMessage => ({
  id: m.id, kind: m.kind, body: m.body, name, avatar, profileId: m.profileId, at: m.at, createdAt: m.createdAt.getTime(),
});

/** Saves a message and sends it to the room. */
export async function say(party: Party, kind: PartyMessageKind, body: string, who?: { id: string; name: string; avatar: number }, at?: number) {
  const [m] = await db.insert(partyMessages).values({ partyId: party.id, profileId: who?.id ?? null, kind, body, at: at ?? null }).returning();
  await publish(party.id, { type: "message", message: toWire(m, who?.name ?? null, who?.avatar ?? null) });
}

// ---------------------------------------------------------------- membership

/** Starts a party for a film with this profile as host. */
export async function startParty(titleId: string, profileId: string, userId: string) {
  if (!getFilm(titleId)) throw new Error("Not a film");
  for (let tries = 0; tries < 5; tries++) {
    const code = partyCode((n) => randomBytes(n));
    const [p] = await db.insert(parties).values({ code, titleId, hostProfileId: profileId }).onConflictDoNothing().returning();
    if (!p) continue;
    await db.insert(partyMembers).values({ partyId: p.id, profileId, userId });
    return p;
  }
  throw new Error("Couldn't make a party code");
}

/** Adds a profile to the party (or brings them back). Returns false if it's full. */
export async function join(party: Party, profile: { id: string; name: string; avatar: number }, userId: string, max: number) {
  const rows = await memberRows(party.id);
  const mine = rows.find((r) => r.m.profileId === profile.id);
  const here = rows.filter((r) => isHere(asMember(r.m), Date.now()) && r.m.profileId !== profile.id).length;
  if (!mine && here >= max) return false;
  await db.insert(partyMembers).values({ partyId: party.id, profileId: profile.id, userId })
    .onConflictDoUpdate({ target: [partyMembers.partyId, partyMembers.profileId], set: { leftAt: null, lastSeenAt: new Date() } });
  if (!mine || mine.m.leftAt || !isHere(asMember(mine.m), Date.now())) await say(party, "system", `${profile.name} joined`);
  return true;
}

export async function touch(partyId: string, profileId: string) {
  await db.update(partyMembers).set({ lastSeenAt: new Date() })
    .where(and(eq(partyMembers.partyId, partyId), eq(partyMembers.profileId, profileId)));
}

/** Marks someone as gone without waiting for their check-ins to time out. */
export async function markAway(partyId: string, profileId: string) {
  await db.update(partyMembers).set({ lastSeenAt: new Date(Date.now() - PRESENCE_MS - 1000) })
    .where(and(eq(partyMembers.partyId, partyId), eq(partyMembers.profileId, profileId)));
}

export async function leave(party: Party, profile: { id: string; name: string }) {
  await db.update(partyMembers).set({ leftAt: new Date() })
    .where(and(eq(partyMembers.partyId, party.id), eq(partyMembers.profileId, profile.id)));
  await say(party, "system", `${profile.name} left`);
  await publish(party.id, { type: "members", members: await getMembers(party) });
}

export async function isMember(partyId: string, profileId: string) {
  const [m] = await db.select().from(partyMembers).where(and(eq(partyMembers.partyId, partyId), eq(partyMembers.profileId, profileId)));
  return Boolean(m && !m.leftAt);
}
