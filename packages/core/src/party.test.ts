import { describe, expect, it } from "vitest";
import { canControl, cleanMessage, clockOffset, controller, correction, expectedPosition, isPartyCode, partyCode, SYNC } from "./party";

describe("expectedPosition", () => {
  const s = { playing: true, position: 10, stateAt: 1_000, rev: 1 };
  it("moves on while playing", () => expect(expectedPosition(s, 4_000)).toBe(13));
  it("stays put while paused", () => expect(expectedPosition({ ...s, playing: false }, 9_000)).toBe(10));
  it("stops at the end of the film", () => expect(expectedPosition(s, 1_000_000, 60)).toBe(60));
  it("never goes backwards for a clock that's slightly behind", () => expect(expectedPosition(s, 900)).toBe(10));
});

describe("clockOffset", () => {
  it("trusts the quickest round trips", () => {
    const samples = [
      { sent: 0, received: 20, server: 510 },     // offset 500, fast
      { sent: 100, received: 120, server: 610 },  // offset 500, fast
      { sent: 200, received: 1200, server: 1300 }, // slow and skewed
    ];
    expect(clockOffset(samples)).toBe(500);
  });
  it("is zero with no samples", () => expect(clockOffset([])).toBe(0));
});

describe("correction", () => {
  it("leaves small drift alone", () => expect(correction(10, 10.1, true)).toEqual({ seek: null, rate: 1 }));
  it("speeds up when behind and slows when ahead", () => {
    expect(correction(10, 11, true).rate).toBeCloseTo(1 + SYNC.gain);
    expect(correction(11, 10, true).rate).toBeCloseTo(1 - SYNC.gain);
  });
  it("eases gently for small gaps and never past the cap", () => {
    expect(correction(10, 10.3, true).rate).toBeCloseTo(1.03);
    expect(correction(10, 11.9, true).rate).toBeCloseTo(1 + SYNC.nudge);
  });
  it("jumps when far off", () => expect(correction(10, 30, true)).toEqual({ seek: 30, rate: 1 }));
  it("lines up exactly when paused", () => expect(correction(10, 10.5, false)).toEqual({ seek: 10.5, rate: 1 }));
});

describe("controller", () => {
  const now = 100_000;
  const m = (profileId: string, joinedAt: number, lastSeenAt = now, leftAt: number | null = null) => ({ profileId, joinedAt, lastSeenAt, leftAt });
  it("is the host while they're here", () => expect(controller("h", [m("a", 1), m("h", 2)], now)).toBe("h"));
  it("passes to the longest-present member when the host leaves", () => {
    expect(controller("h", [m("b", 5), m("a", 1), m("h", 0, now, 50)], now)).toBe("a");
    expect(controller("h", [m("a", 1, 0), m("b", 5)], now)).toBe("b");
  });
  it("lets anyone control when the host allows it", () => {
    expect(canControl("b", "h", [m("h", 0), m("b", 1)], false, now)).toBe(false);
    expect(canControl("b", "h", [m("h", 0), m("b", 1)], true, now)).toBe(true);
  });
});

describe("codes and messages", () => {
  it("makes valid codes without lookalike characters", () => {
    let seed = 1;
    const random = (n: number) => Uint8Array.from({ length: n }, () => (seed = (seed * 97 + 13) % 256));
    const code = partyCode(random);
    expect(isPartyCode(code)).toBe(true);
    expect(code).not.toMatch(/[01OIL]/);
  });
  it("cleans chat", () => {
    expect(cleanMessage("  hi\n\nthere \u0007")).toBe("hi there");
    expect(cleanMessage("   ")).toBeNull();
    expect([...cleanMessage("x".repeat(400))!]).toHaveLength(280);
  });
});
