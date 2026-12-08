/** Formatting shared by studio server and client components. */

export const bytes = (n: number) =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : n >= 1024 ** 2 ? `${Math.round(n / 1024 ** 2)} MB` : n > 0 ? `${Math.round(n / 1024)} KB` : "—";

/** "3 min ago", "2 h ago", or a date once it's more than a day old. */
export function ago(date: Date | string | null, now = Date.now()) {
  if (!date) return "—";
  const d = new Date(date);
  const s = Math.max(0, Math.round((now - d.getTime()) / 1000));
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function seconds(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return "—";
  const m = Math.floor(n / 60), s = Math.round(n % 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m} min ${s} s` : `${s} s`;
}

/** Parses "1:23", "83" or "1:02:03" into seconds; null for empty input. */
export function parseClock(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return NaN;
  return t.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);
}

export function clockText(n: number | null | undefined) {
  if (n == null) return "";
  const whole = Math.round(n * 10) / 10;
  const m = Math.floor(whole / 60), s = whole - m * 60;
  return `${m}:${s < 10 ? "0" : ""}${Number.isInteger(s) ? s : s.toFixed(1)}`;
}

export const AUDIT_LABEL: Record<string, string> = {
  "media.queue": "Queued conversion",
  "job.cancel": "Cancelled conversion",
  "job.retry": "Retried conversion",
  "markers.save": "Edited skip markers",
  "markers.reset": "Reset skip markers",
  "subtitle.upload": "Uploaded subtitles",
  "subtitle.delete": "Removed subtitles",
};
