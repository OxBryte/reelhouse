/**
 * Keeping a watch party in sync. The server stores playback as an anchor (position at a
 * moment, playing or not). Each viewer estimates the gap between their clock and the
 * server's, works out where the film should be, and nudges their player towards it:
 * small drift is fixed by playing a little faster or slower, big drift by jumping.
 */

export type PartyState = { playing: boolean; position: number; stateAt: number; rev: number };

/** Where the film should be at server time `serverNow` (ms), in seconds. */
export function expectedPosition(s: PartyState, serverNow: number, duration = Infinity): number {
  const p = s.playing ? s.position + Math.max(0, serverNow - s.stateAt) / 1000 : s.position;
  return Math.max(0, Math.min(duration, p));
}

/** One round trip: sent and received on the local clock, `server` the server's clock in between. */
export type ClockSample = { sent: number; received: number; server: number };

/**
 * The server clock minus the local clock, in ms. Uses the quickest round trips, since slow
 * ones were probably delayed one way more than the other.
 */
export function clockOffset(samples: ClockSample[]): number {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a.received - a.sent - (b.received - b.sent));
  const best = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 3)));
  const offsets = best.map((s) => s.server - (s.sent + s.received) / 2).sort((a, b) => a - b);
  return offsets[Math.floor(offsets.length / 2)];
}

export const SYNC = {
  /** Closer than this counts as in sync. */
  tolerance: 0.25,
  /** Further than this, jump instead of easing. */
  jump: 2,
  /** The most faster or slower to play while easing back; less for smaller gaps. */
  nudge: 0.1,
  /** Rate change per second of drift, so a 0.5 s gap closes in about 10 s and a 1.5 s one in about 15. */
  gain: 0.1,
};

export type Correction = { seek: number | null; rate: number };

/** What the local player should do, given where it is and where the party is. */
export function correction(local: number, expected: number, playing: boolean): Correction {
  const drift = expected - local;
  if (!playing) return { seek: Math.abs(drift) > SYNC.tolerance ? expected : null, rate: 1 };
  if (Math.abs(drift) > SYNC.jump) return { seek: expected, rate: 1 };
  if (Math.abs(drift) <= SYNC.tolerance) return { seek: null, rate: 1 };
  const step = Math.min(SYNC.nudge, Math.max(0.03, Math.abs(drift) * SYNC.gain));
  return { seek: null, rate: drift > 0 ? 1 + step : 1 - step };
}

export type PartyMember = { profileId: string; joinedAt: number; lastSeenAt: number; leftAt: number | null };

/** A member who hasn't checked in for this long is treated as gone. */
export const PRESENCE_MS = 45_000;

export const isHere = (m: PartyMember, now: number) => m.leftAt == null && now - m.lastSeenAt < PRESENCE_MS;

/**
 * Who holds the remote. The host, while they're here; otherwise whoever has been in the
 * party longest, so the film never gets stuck with nobody able to press play.
 */
export function controller(hostId: string | null, members: PartyMember[], now: number): string | null {
  const here = members.filter((m) => isHere(m, now));
  if (hostId && here.some((m) => m.profileId === hostId)) return hostId;
  return here.sort((a, b) => a.joinedAt - b.joinedAt)[0]?.profileId ?? null;
}

export const canControl = (profileId: string, hostId: string | null, members: PartyMember[], anyone: boolean, now: number) =>
  anyone || controller(hostId, members, now) === profileId;

/** Invite codes: no 0/O or 1/I/L, so they survive being read aloud. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CODE_LENGTH = 8;

export function partyCode(random: (n: number) => Uint8Array): string {
  // Rejection sampling keeps every character equally likely.
  const out: string[] = [];
  const limit = 256 - (256 % ALPHABET.length);
  while (out.length < CODE_LENGTH) {
    for (const b of random(CODE_LENGTH * 2)) {
      if (b < limit && out.length < CODE_LENGTH) out.push(ALPHABET[b % ALPHABET.length]);
    }
  }
  return out.join("");
}

export const isPartyCode = (s: string) => new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`).test(s);

/** The reactions people can send, shown floating over the film. */
export const REACTIONS = ["😂", "😱", "😍", "👏", "🔥", "😢"] as const;
export const isReaction = (s: string): s is (typeof REACTIONS)[number] => (REACTIONS as readonly string[]).includes(s);

export const MAX_MEMBERS = 8;
export const MAX_MESSAGE = 280;

/** Trims, collapses whitespace and caps a chat message; null if nothing's left. */
export function cleanMessage(text: string): string | null {
  const t = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return t ? [...t].slice(0, MAX_MESSAGE).join("") : null;
}
