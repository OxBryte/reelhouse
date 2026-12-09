import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getFilm } from "@reelhouse/core/catalog";
import { canControl, cleanMessage, isReaction } from "@reelhouse/core/party";
import { parties } from "@reelhouse/db/schema";
import { db } from "@/db";
import {
  findParty, getMembers, getMessages, isMember, leave, markAway, membersForControl, publish, say, subscribe, touch, wireState,
  type Party, type PartyEvent,
} from "@/lib/party";
import { getProfile, getUser } from "@/lib/session";

type Ctx = { params: Promise<{ code: string }> };
const HEARTBEAT_MS = 15_000;

async function viewer(ctx: Ctx) {
  const [user, profile, { code }] = await Promise.all([getUser(), getProfile(), ctx.params]);
  if (!user || !profile) return { error: new Response("Sign in first", { status: 401 }) } as const;
  const party = await findParty(code);
  if (!party) return { error: new Response("No such party", { status: 404 }) } as const;
  if (!(await isMember(party.id, profile.id))) return { error: new Response("Join the party first", { status: 403 }) } as const;
  return { user, profile, party } as const;
}

// Open streams per member in this process, so closing one tab doesn't mark someone away
// while another is still open.
const open = (globalThis as unknown as { partyStreams?: Map<string, number> }).partyStreams ??= new Map();

/** The live feed: a snapshot, then every change, with a heartbeat that carries server time. */
export async function GET(req: Request, ctx: Ctx) {
  const v = await viewer(ctx);
  if ("error" in v) return v.error;
  const { party, profile } = v;
  const key = `${party.id}:${profile.id}`;
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (!closed) controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const stop = await subscribe(party.id, (e: PartyEvent) => send(e.type, e));
      await touch(party.id, profile.id);
      open.set(key, (open.get(key) ?? 0) + 1);
      const [members, messages] = await Promise.all([getMembers(party), getMessages(party.id)]);
      send("snapshot", { state: wireState(party), members, messages, ended: Boolean(party.endedAt), server: Date.now() });
      await publish(party.id, { type: "members", members });

      let lastHere = "";
      const beat = setInterval(async () => {
        try {
          await touch(party.id, profile.id);
          const [fresh] = await db.select().from(parties).where(eq(parties.id, party.id));
          // Also a resync, in case an event was missed while the listener reconnected.
          send("ping", { server: Date.now(), state: fresh ? wireState(fresh) : null });
          // Presence changes quietly as people time out; tell the room when it does.
          const m = fresh ? await getMembers(fresh) : [];
          const here = m.map((x) => `${x.profileId}${x.here}${x.remote}`).join();
          if (lastHere && here !== lastHere) send("members", { type: "members", members: m });
          lastHere = here;
        } catch { /* next beat will try again */ }
      }, HEARTBEAT_MS);

      req.signal.addEventListener("abort", async () => {
        closed = true;
        clearInterval(beat);
        stop();
        const left = (open.get(key) ?? 1) - 1;
        if (left > 0) open.set(key, left);
        else {
          open.delete(key);
          await markAway(party.id, profile.id).catch(() => {});
          const [fresh] = await db.select().from(parties).where(eq(parties.id, party.id));
          if (fresh) await publish(party.id, { type: "members", members: await getMembers(fresh) }).catch(() => {});
        }
        try { controller.close(); } catch { /* already closed */ }
      });
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}

const action = z.discriminatedUnion("type", [
  z.object({ type: z.literal("time") }),
  z.object({ type: z.enum(["play", "pause", "seek"]), position: z.number().finite().min(0) }),
  z.object({ type: z.literal("chat"), body: z.string().max(2000), at: z.number().finite().optional() }),
  z.object({ type: z.literal("react"), emoji: z.string().max(8), at: z.number().finite().optional() }),
  z.object({ type: z.literal("settings"), anyoneControls: z.boolean() }),
  z.object({ type: z.literal("end") }),
  z.object({ type: z.literal("leave") }),
]);

// Short in-memory limits: enough to stop a stuck key or a script flooding the room.
const recent = (globalThis as unknown as { partyRate?: Map<string, number[]> }).partyRate ??= new Map();
function allowed(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (hits.length >= max) { recent.set(key, hits); return false; }
  hits.push(now);
  recent.set(key, hits);
  return true;
}

export async function POST(req: Request, ctx: Ctx) {
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const a = parsed.data;
  // Clock samples need to be quick, so they skip the database.
  if (a.type === "time") return Response.json({ server: Date.now() });

  const v = await viewer(ctx);
  if ("error" in v) return v.error;
  const { party, profile } = v;
  const who = { id: profile.id, name: profile.name, avatar: profile.avatar };
  if (party.endedAt && a.type !== "leave") return Response.json({ error: "This party has ended" }, { status: 410 });
  const isHost = party.hostProfileId === profile.id;

  switch (a.type) {
    case "play": case "pause": case "seek": {
      if (!allowed(`ctl:${profile.id}`, 12, 5_000)) return Response.json({ error: "Slow down" }, { status: 429 });
      if (!canControl(profile.id, party.hostProfileId, await membersForControl(party.id), party.anyoneControls, Date.now())) {
        return Response.json({ error: "Only the host can do that" }, { status: 403 });
      }
      const duration = getFilm(party.titleId)?.duration ?? Infinity;
      const playing = a.type === "seek" ? party.playing : a.type === "play";
      const [next] = await db.update(parties)
        .set({ playing, position: Math.min(a.position, duration), stateAt: new Date(), rev: party.rev + 1 })
        .where(and(eq(parties.id, party.id), isNull(parties.endedAt))).returning();
      if (!next) return Response.json({ error: "This party has ended" }, { status: 410 });
      await publish(party.id, { type: "state", state: wireState(next, profile.name) });
      return Response.json({ state: wireState(next, profile.name) });
    }
    case "chat": {
      const body = cleanMessage(a.body);
      if (!body) return Response.json({ error: "Say something first" }, { status: 400 });
      if (!allowed(`chat:${profile.id}`, 5, 5_000)) return Response.json({ error: "You're sending messages too fast" }, { status: 429 });
      await say(party, "chat", body, who, a.at);
      return Response.json({ ok: true });
    }
    case "react": {
      if (!isReaction(a.emoji)) return Response.json({ error: "Unknown reaction" }, { status: 400 });
      if (!allowed(`react:${profile.id}`, 10, 5_000)) return Response.json({ error: "Slow down" }, { status: 429 });
      await say(party, "reaction", a.emoji, who, a.at);
      return Response.json({ ok: true });
    }
    case "settings": {
      if (!isHost) return Response.json({ error: "Only the host can change that" }, { status: 403 });
      const [next] = await db.update(parties).set({ anyoneControls: a.anyoneControls }).where(eq(parties.id, party.id)).returning();
      await publish(party.id, { type: "state", state: wireState(next) });
      await say(party, "system", a.anyoneControls ? `${profile.name} gave everyone the remote` : `${profile.name} took back the remote`);
      return Response.json({ ok: true });
    }
    case "end": {
      if (!isHost) return Response.json({ error: "Only the host can end the party" }, { status: 403 });
      await db.update(parties).set({ endedAt: new Date(), playing: false }).where(eq(parties.id, party.id));
      await say(party, "system", `${profile.name} ended the party`);
      await publish(party.id, { type: "ended" });
      return Response.json({ ok: true });
    }
    case "leave": {
      await leave(party as Party, profile);
      return Response.json({ ok: true });
    }
  }
}
