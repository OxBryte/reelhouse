/** Plays per day as simple bars, with the numbers in a table for screen readers. */
export function PlaysChart({ days }: { days: { day: string; plays: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.plays));
  const label = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <figure>
      <div aria-hidden className="flex h-40 items-end gap-1.5">
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full flex-1 flex-col justify-end">
            <span className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full rounded bg-black px-1.5 py-0.5 text-xs opacity-0 transition-opacity group-hover:opacity-100">{d.plays}</span>
            <div className={`rounded-t-sm ${d.plays ? "bg-bulb" : "bg-screen/10"}`} style={{ height: `${d.plays ? Math.max(4, (d.plays / max) * 100) : 2}%` }} />
          </div>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-dim">
        <span>{label(days[0].day)}</span><span>Today</span>
      </div>
      <table className="sr-only">
        <caption>Films played per day</caption>
        <tbody>{days.map((d) => <tr key={d.day}><th>{label(d.day)}</th><td>{d.plays}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
