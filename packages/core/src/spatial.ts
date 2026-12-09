/**
 * Moving focus with a TV remote's arrows. Given the focused box and the others on screen,
 * picks the one a person would expect: in that direction, lined up with the current one if
 * anything is, then as close as possible. So Down from a row goes to the item below rather
 * than one diagonally nearer.
 */

export type Rect = { left: number; top: number; width: number; height: number };
export type Direction = "up" | "down" | "left" | "right";

const right = (r: Rect) => r.left + r.width;
const bottom = (r: Rect) => r.top + r.height;

/** How far apart two ranges are along one axis; 0 if they overlap. */
const gap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, b0 - a1, a0 - b1);

/** Score for moving from `from` to `to`, or null if `to` isn't in that direction. Lower is better. */
export function moveScore(from: Rect, to: Rect, dir: Direction): number | null {
  // A little slack, so boxes that touch or overlap by a pixel still count.
  const e = 1;
  let ahead: number, side: number;
  switch (dir) {
    case "right": if (to.left < right(from) - e) return null; ahead = to.left - right(from); side = gap(from.top, bottom(from), to.top, bottom(to)); break;
    case "left": if (right(to) > from.left + e) return null; ahead = from.left - right(to); side = gap(from.top, bottom(from), to.top, bottom(to)); break;
    case "down": if (to.top < bottom(from) - e) return null; ahead = to.top - bottom(from); side = gap(from.left, right(from), to.left, right(to)); break;
    case "up": if (bottom(to) > from.top + e) return null; ahead = from.top - bottom(to); side = gap(from.left, right(from), to.left, right(to)); break;
  }
  // Prefer boxes lined up with the current one, then the nearest centre along the other axis.
  const centre = dir === "left" || dir === "right"
    ? Math.abs(from.top + from.height / 2 - (to.top + to.height / 2))
    : Math.abs(from.left + from.width / 2 - (to.left + to.width / 2));
  // Anything lined up beats anything that isn't; off to the side is a fallback for gaps.
  const offside = side > 0 ? 100_000 : 0;
  return offside + Math.max(0, ahead) + side * 3 + centre * 0.1;
}

/** The index of the best next box, or -1 if nothing lies that way. */
export function nextFocus(from: Rect, candidates: Rect[], dir: Direction): number {
  let best = -1, bestScore = Infinity;
  candidates.forEach((c, i) => {
    const s = moveScore(from, c, dir);
    if (s != null && s < bestScore) { best = i; bestScore = s; }
  });
  return best;
}

/** Remote and keyboard keys mapped to what they mean on a TV screen. */
export function tvKey(e: { key: string; keyCode?: number }): Direction | "select" | "back" | null {
  switch (e.key) {
    case "ArrowUp": return "up";
    case "ArrowDown": return "down";
    case "ArrowLeft": return "left";
    case "ArrowRight": return "right";
    case "Enter": return "select";
    case "Escape": case "Backspace": case "GoBack": case "BrowserBack": return "back";
  }
  // LG webOS and Samsung Tizen send their own codes for Back.
  if (e.keyCode === 461 || e.keyCode === 10009) return "back";
  return null;
}

/** Whether a user agent looks like a TV or streaming stick, to offer TV mode. */
export const looksLikeTv = (ua: string) => /SmartTV|SMART-TV|Tizen|Web0S|webOS|HbbTV|BRAVIA|AFT[A-Z]|CrKey|GoogleTV|Android TV|AppleTV|Roku|NetCast|VIDAA/i.test(ua);
