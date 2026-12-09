import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { filmsFor, getFilm } from "@reelhouse/core/catalog";
import { MAX_MEMBERS } from "@reelhouse/core/party";
import { PartyRoom } from "@/components/party/party-room";
import { PlainShell } from "@/components/plain-shell";
import { requireMember } from "@/lib/access";
import { getStream } from "@/lib/media";
import { findParty, join } from "@/lib/party";
import { requireProfile } from "@/lib/session";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const party = await findParty((await params).code);
  return { title: party ? `Watch party: ${getFilm(party.titleId)?.name ?? "film"}` : "Watch party" };
}

function Stop({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <PlainShell narrow>
      <h1 className="text-3xl font-extrabold">{title}</h1>
      <div className="mt-3 space-y-5 text-dim">{children}</div>
    </PlainShell>
  );
}

export default async function PartyPage({ params }: Props) {
  const [{ access, user }, profile, { code }] = await Promise.all([requireMember(), requireProfile(), params]);
  if (!access.ok) return null;
  const party = await findParty(code.toUpperCase());
  if (!party) notFound();
  const film = getFilm(party.titleId);
  if (!film) notFound();

  if (party.endedAt) {
    return <Stop title="This party is over"><p>The host has ended it. You can still watch {film.name} on your own.</p><Link href={`/watch/${film.id}`} className="btn btn-main">Watch {film.name}</Link></Stop>;
  }
  // Parties have open chat, so kids profiles stay out of them.
  if (profile.kids || !filmsFor(profile.kids).some((f) => f.id === film.id)) {
    return <Stop title="Not on a kids profile"><p>Watch parties have a chat with other people, so they’re only on grown-up profiles.</p><Link href="/profiles" className="btn btn-main">Switch profile</Link></Stop>;
  }
  if (!(await join(party, profile, user.id, MAX_MEMBERS))) {
    return <Stop title="This party is full"><p>Watch parties hold {MAX_MEMBERS} people. Ask the host to start another, or try again when someone leaves.</p><Link href="/browse" className="btn btn-main">Back to Reelhouse</Link></Stop>;
  }

  const stream = await getStream(film.id, access.plan.maxHeight);
  return (
    <PartyRoom
      code={party.code} me={profile.id} myName={profile.name} hostId={party.hostProfileId}
      film={{ id: film.id, name: film.name, duration: film.duration, video: film.video, backdrop: film.backdrop }}
      hls={stream?.hls ?? null} subtitles={stream?.subtitles ?? []}
    />
  );
}
