import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { outbox } from "@reelhouse/db/schema";
import { PlainShell } from "@/components/plain-shell";
import { db } from "@/db";
import { canReadMail } from "@/lib/dev-mail";

export const metadata: Metadata = { title: "Email", robots: { index: false } };
type Props = { params: Promise<{ id: string }> };

export default async function DevMailItem({ params }: Props) {
  if (!(await canReadMail())) notFound();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [m] = await db.select().from(outbox).where(eq(outbox.id, id));
  if (!m) notFound();
  const links = [...m.text.matchAll(/https?:\/\/\S+/g)].map((x) => x[0]);
  return (
    <PlainShell>
      <Link href="/dev/mail" className="text-sm text-dim hover:text-screen">← Test inbox</Link>
      <h1 className="mt-3 text-2xl font-extrabold">{m.subject}</h1>
      <p className="text-dim">To {m.to} · {m.createdAt.toLocaleString("en-GB")}</p>
      {links.length > 0 && <p className="mt-3 space-x-3">{links.map((l) => <a key={l} href={l} className="break-all font-semibold text-sky-300 underline">{new URL(l).pathname}</a>)}</p>}
      {/* Sandboxed, so nothing in an email can run script or reach this page. */}
      <iframe title="Email preview" sandbox="" srcDoc={m.html} className="mt-5 h-[640px] w-full rounded-lg bg-house ring-1 ring-screen/10" />
    </PlainShell>
  );
}
