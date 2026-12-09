import type { Metadata } from "next";
import { money } from "@reelhouse/core/plans";
import { Badge, PageHead, Panel, Stat } from "@/components/studio/ui";
import { getMembers } from "@/lib/members";
import { ago } from "@/lib/studio-format";

export const metadata: Metadata = { title: "Members" };

const STATE: Record<string, [Parameters<typeof Badge>[0]["tone"], string]> = {
  trial: ["blue", "Trial"], active: ["green", "Paying"], grace: ["red", "Payment failed"], ending: ["amber", "Cancelling"], staff: ["blue", "Admin"],
};

export default async function StudioMembers() {
  const { members, mrr, byPlan, totals } = await getMembers();
  return (
    <>
      <PageHead title="Members" intro="Accounts, their plans, and monthly revenue. Demo payments count the same as Stripe ones." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Monthly revenue" value={money(mrr)} note={`${totals.paying} paying`} />
        <Stat label="On a free trial" value={totals.trial} />
        <Stat label="Payment failed" value={totals.pastDue} />
        <Stat label="Cancelling" value={totals.cancelling} />
      </div>
      <Panel title="Plans" className="mt-6">
        <ul className="grid gap-3 sm:grid-cols-3">
          {byPlan.map(({ plan, count }) => (
            <li key={plan.id} className="rounded-md bg-house/60 p-4"><p className="text-dim">{plan.name}</p><p className="text-2xl font-bold tabular-nums">{count}</p></li>
          ))}
        </ul>
      </Panel>
      <div className="mt-6 overflow-x-auto rounded-lg ring-1 ring-screen/10">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="bg-velvet text-dim"><tr>
            <th className="p-3 font-medium">Email</th><th className="p-3 font-medium">Plan</th><th className="p-3 font-medium">Status</th>
            <th className="p-3 font-medium">Renews or ends</th><th className="p-3 text-right font-medium">Profiles</th><th className="p-3 text-right font-medium">Paid in total</th><th className="p-3 font-medium">Joined</th>
          </tr></thead>
          <tbody className="divide-y divide-screen/10">
            {members.map((m) => {
              const state = m.role === "admin" ? STATE.staff : m.access.ok ? STATE[m.access.state] : null;
              return (
                <tr key={m.id}>
                  <td className="p-3">{m.email}{!m.verified && <span className="ml-2 text-xs text-dim">unconfirmed</span>}</td>
                  <td className="p-3">{m.plan?.name ?? <span className="text-dim">None</span>}{m.sub && <span className="ml-1 text-xs text-dim">({m.sub.provider})</span>}</td>
                  <td className="p-3">{state ? <Badge tone={state[0]}>{state[1]}</Badge> : <Badge tone="grey">{m.sub ? "Ended" : "No plan"}</Badge>}</td>
                  <td className="p-3 tabular-nums text-dim">{m.sub ? m.sub.currentPeriodEnd.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                  <td className="p-3 text-right tabular-nums">{m.profiles}</td>
                  <td className="p-3 text-right tabular-nums">{money(m.paid)}</td>
                  <td className="p-3 text-dim">{ago(m.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
