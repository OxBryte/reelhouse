import type { Film } from "@reelhouse/core/types";

/** Films that can lead the home page. */
export const FEATURED = ["sintel", "spring", "cosmos-laundromat", "sprite-fright", "charge", "tears-of-steel"];

/** The themed rows on the home page, shared by the web and TV layouts. */
export const SHELVES: [string, (f: Film) => boolean][] = [
  ["Over in fifteen minutes", (f) => f.duration <= 15 * 60],
  ["Laugh out loud", (f) => f.moods.funny >= 3],
  ["Lights off", (f) => f.moods.spooky >= 2],
  ["Hard-boiled", (f) => f.genres.includes("Noir")],
  ["Silent giants", (f) => f.genres.includes("Silent")],
  ["What did I just watch?", (f) => f.moods.mindbending >= 2],
  ["Animated worlds", (f) => f.genres.includes("Animation")],
];
