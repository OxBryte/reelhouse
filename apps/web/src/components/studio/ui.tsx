import type { JobStatus, MediaStatus } from "@reelhouse/db/schema";

const TONE = {
  green: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
  amber: "bg-amber-500/15 text-amber-200 ring-amber-400/30",
  red: "bg-bulb/15 text-alarm ring-bulb/40",
  blue: "bg-sky-500/15 text-sky-200 ring-sky-400/30",
  grey: "bg-screen/5 text-dim ring-screen/15",
} as const;
type Tone = keyof typeof TONE;

export function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE[tone]}`}>{children}</span>;
}

const MEDIA: Record<MediaStatus | "none", [Tone, string]> = {
  ready: ["green", "Streaming"], processing: ["blue", "Converting"], queued: ["amber", "Queued"], failed: ["red", "Failed"], none: ["grey", "Archive only"],
};
export const MediaBadge = ({ status }: { status: MediaStatus | "none" }) => <Badge tone={MEDIA[status][0]}>{MEDIA[status][1]}</Badge>;

const JOB: Record<JobStatus, [Tone, string]> = {
  running: ["blue", "Running"], queued: ["amber", "Waiting"], done: ["green", "Done"], failed: ["red", "Failed"], cancelled: ["grey", "Cancelled"],
};
export const JobBadge = ({ status }: { status: JobStatus }) => <Badge tone={JOB[status][0]}>{JOB[status][1]}</Badge>;

export function Panel({ title, action, children, className = "" }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg bg-velvet p-5 ring-1 ring-screen/10 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-velvet p-5 ring-1 ring-screen/10">
      <p className="text-sm text-dim">{label}</p>
      <p className="mt-1 text-3xl font-extrabold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-sm text-dim">{note}</p>}
    </div>
  );
}

export function Meter({ value, tone = "bulb" }: { value: number; tone?: "bulb" | "sky" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-screen/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <div className={`h-full rounded-full transition-[width] duration-500 ${tone === "sky" ? "bg-sky-400" : "bg-bulb"}`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function PageHead({ title, intro, action }: { title: string; intro?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {intro && <p className="mt-1 max-w-2xl text-dim">{intro}</p>}
      </div>
      {action}
    </div>
  );
}
