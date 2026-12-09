import { describe, expect, it } from "vitest";
import { looksLikeTv, moveScore, nextFocus, tvKey, type Rect } from "./spatial";

const box = (left: number, top: number, width = 100, height = 60): Rect => ({ left, top, width, height });

describe("nextFocus", () => {
  // Two rows of cards, the second offset by half a card.
  const row1 = [box(0, 0), box(110, 0), box(220, 0), box(330, 0)];
  const row2 = [box(55, 100), box(165, 100), box(275, 100)];
  const all = [...row1, ...row2];

  it("moves along a row", () => {
    expect(nextFocus(row1[1], all, "right")).toBe(2);
    expect(nextFocus(row1[1], all, "left")).toBe(0);
  });
  it("goes nowhere past the end", () => {
    expect(nextFocus(row1[3], all, "right")).toBe(-1);
    expect(nextFocus(row1[0], all, "up")).toBe(-1);
  });
  it("goes down to the most lined-up card", () => {
    expect(nextFocus(row1[2], all, "down")).toBe(5);
    expect(nextFocus(row2[0], all, "up")).toBe(0);
  });
  it("prefers a lined-up box over a nearer one off to the side", () => {
    const from = box(0, 0);
    const diagonal = box(120, 70); // nearer, but beside
    const below = box(0, 200); // further, but straight down
    expect(nextFocus(from, [diagonal, below], "down")).toBe(1);
  });
  it("ignores boxes behind", () => {
    expect(moveScore(box(200, 0), box(0, 0), "right")).toBeNull();
  });
});

describe("tvKey", () => {
  it("reads arrows, select and the different back buttons", () => {
    expect(tvKey({ key: "ArrowDown" })).toBe("down");
    expect(tvKey({ key: "Enter" })).toBe("select");
    expect(tvKey({ key: "Escape" })).toBe("back");
    expect(tvKey({ key: "Unidentified", keyCode: 10009 })).toBe("back");
    expect(tvKey({ key: "a" })).toBeNull();
  });
});

describe("looksLikeTv", () => {
  it("spots TVs and sticks but not phones or laptops", () => {
    expect(looksLikeTv("Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 Chrome/94 Safari/537.36 WebAppManager")).toBe(true);
    expect(looksLikeTv("Mozilla/5.0 (Linux; Android 9; AFTMM Build/PS7233) AppleWebKit/537.36")).toBe(true);
    expect(looksLikeTv("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15")).toBe(false);
    expect(looksLikeTv("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140 Safari/537.36")).toBe(false);
  });
});
