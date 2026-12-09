import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const WINDOW = 6 * 3600;

function secret() {
  const s = process.env.MEDIA_SECRET;
  if (!s || s.length < 16) throw new Error("MEDIA_SECRET is not set (any long random string)");
  return s;
}
const sign = (titleId: string, revision: number, cap: number, exp: number) =>
  createHmac("sha256", secret()).update(`${titleId}:${revision}:${cap}:${exp}`).digest("base64url").slice(0, 32);

/**
 * A link token for one revision of a title: `revision.cap.expiry.signature`, where cap is
 * the tallest picture the viewer's plan may stream. It's signed, so it can't be raised.
 * Expiry rounds up to a 6-hour window, so links stay the same (and cacheable) within it,
 * and every link lives at least 6 hours, long enough for any film in the catalog.
 */
export function mediaToken(titleId: string, revision: number, cap: number, now = Date.now()) {
  const exp = (Math.ceil(now / 1000 / WINDOW) + 1) * WINDOW;
  return `${revision}.${cap}.${exp}.${sign(titleId, revision, cap, exp)}`;
}

export function readToken(titleId: string, token: string, now = Date.now()): { revision: number; cap: number } | null {
  const m = /^(\d{1,6})\.(\d{3,4})\.(\d{10})\.([\w-]{32})$/.exec(token);
  if (!m) return null;
  const revision = Number(m[1]), cap = Number(m[2]), exp = Number(m[3]);
  if (exp * 1000 < now) return null;
  const want = Buffer.from(sign(titleId, revision, cap, exp)), got = Buffer.from(m[4]);
  return want.length === got.length && timingSafeEqual(want, got) ? { revision, cap } : null;
}
