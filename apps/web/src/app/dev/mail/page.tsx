import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc } from "drizzle-orm";
import { outbox } from "@reelhouse/db/schema";
import { PlainShell } from "@/components/plain-shell";
import { db } from "@/db";
import { canReadMail } from "@/lib/dev-mail";
import { ago } from "@/lib/studio-format";

export const metadata: Metadata = { title: "Test inbox", robots: { index: false } };

export default async function DevMail() {
  if (!(await canReadMail())) notFound();
  const mail = await db.select({ id: outbox.id, to: outbox.to, subject: outbox.subject, createdAt: outbox.createdAt, kind: outbox.kind })
    .from(outbox).orderBy(desc(outbox.createdAt)).limit(100);
  return (
    <PlainShell>
      <h1 className="text-3xl font-extrabold">Test inbox</h1>
      <p className="mt-1 text-dim">Emails the site would send. Nothing leaves this computer until a mail service is set up.</p>
      <ul className="mt-6 divide-y divide-screen/10 rounded-lg ring-1 ring-screen/10">
        {mail.map((m) => (
          <li key={m.id}>
            <Link href={`/dev/mail/${m.id}`} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 hover:bg-screen/5">
              <span><span className="font-semibold">{m.subject}</span> <span className="text-dim">to {m.to}</span></span>
              <span className="text-sm text-dim">{ago(m.createdAt)}</span>
            </Link>
          </li>
        ))}
        {!mail.length && <li className="p-8 text-center text-dim">No emails yet.</li>}
      </ul>
    </PlainShell>
  );
}
