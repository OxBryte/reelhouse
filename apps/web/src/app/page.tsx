import { Clock, Download, Film, Plus, Users } from "lucide-react";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { looksLikeTv } from "@reelhouse/core/spatial";
import { GetStarted } from "@/components/get-started";
import { Logo } from "@/components/logo";
import { Row } from "@/components/row";
import { Showtime } from "@/components/showtime";
import { Rank } from "@/components/rank";
import { Still } from "@/components/still";
import { FILMS, toLineupFilm } from "@reelhouse/core/catalog";
import { getUser } from "@/lib/session";

const FEATURED = ["sintel", "nosferatu", "spring", "metropolis", "big-buck-bunny", "charge", "the-general", "sprite-fright", "cosmos-laundromat", "night-of-the-living-dead"];
const REASONS = [
  { Icon: Film, title: "Full films, no fee", text: "Every film plays from start to finish. No card, no trial, no ads." },
  { Icon: Clock, title: "Ends on time", text: "Showtime plans your film night around the minutes you have." },
  { Icon: Users, title: "Profiles for everyone", text: "Up to five people, each with their own list and place in a film." },
  { Icon: Download, title: "Pick up where you stopped", text: "Pause on your laptop and carry on from the same scene on your phone." },
];
const QUESTIONS = [
  ["What is Reelhouse?", "A streaming site for films that are free to share, plus trailers for what’s new. It’s a portfolio project and is not connected to Netflix."],
  ["How much does it cost?", "Nothing. Every film here is in the public domain or under a Creative Commons licence."],
  ["What is Showtime?", "Tell it how long you have and what mood you’re in. It builds a programme of films, with breaks, that finishes in time."],
  ["Is it good for kids?", "Yes. Turn on the kids option for a profile and it only shows G and PG titles."],
];

export default async function Landing() {
  // TVs and streaming sticks get the remote-friendly version straight away.
  if (looksLikeTv((await headers()).get("user-agent") ?? "")) redirect("/tv");
  if (await getUser()) redirect("/browse");
  const featured = FEATURED.map((id) => FILMS.find((f) => f.id === id)).filter((f) => f !== undefined);
  return (
    <div className="bg-black">
      <section className="relative overflow-hidden border-b-8 border-[#232323]">
        <div aria-hidden className="absolute -inset-x-24 -inset-y-32 grid rotate-[-8deg] grid-cols-3 content-center gap-2 md:grid-cols-6">
          {[...FILMS, ...FILMS.slice(0, 8)].map((f, i) => <div key={i} className="relative aspect-video overflow-hidden rounded"><Still title={f} sizes="260px" /></div>)}
        </div>
        <div className="absolute inset-0 bg-black/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black" />
        <header className="gutter relative flex h-24 items-center justify-between">
          <Logo className="text-4xl sm:text-5xl" />
          <Link href="/login" className="btn btn-main !min-h-11 !px-4">Sign In</Link>
        </header>
        <main className="gutter relative mx-auto max-w-4xl space-y-6 pb-32 pt-20 text-center sm:pb-44 sm:pt-28">
          <h1 className="text-5xl font-black sm:text-7xl">Films that fit the night you have</h1>
          <p className="text-xl font-medium sm:text-2xl">Watch free. Finish on time.</p>
          <p className="pt-2 sm:text-lg">Ready to watch? Enter your email to create your account.</p>
          <GetStarted />
        </main>
      </section>
      <div className="space-y-20 py-16 sm:space-y-28 sm:py-20">
        <Row name="Watch now" ranked>
          {featured.map((f, i) => (
            <div key={f.id} className="flex items-end">
              <Rank n={i + 1} fill="#000" stroke="#fff" />
              <div className="relative z-[1] aspect-[2/3] flex-1 overflow-hidden rounded-lg">
                <Still title={f} sizes="300px" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 to-transparent to-60%" />
                <p className="absolute inset-x-2 bottom-3 text-center font-black leading-tight">{f.name}</p>
              </div>
            </div>
          ))}
        </Row>
        <section className="gutter mx-auto max-w-[1400px]">
          <h2 className="mb-2 text-3xl font-black sm:text-5xl">Try Showtime</h2>
          <p className="mb-10 text-lg text-dim">Pick a time and a mood. See your film night before you sign up.</p>
          <Showtime films={FILMS.map(toLineupFilm)} signedIn={false} />
        </section>
        <section className="gutter mx-auto max-w-[1400px]">
          <h2 className="mb-5 text-2xl font-bold">More reasons to join</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {REASONS.map(({ Icon, title, text }) => (
              <div key={title} className="flex min-h-64 flex-col rounded-2xl bg-gradient-to-br from-[#192247] to-[#210e17] p-6">
                <h3 className="mb-3 text-2xl font-bold">{title}</h3><p className="text-dim">{text}</p>
                <Icon className="ml-auto mt-auto text-bulb" size={56} aria-hidden />
              </div>
            ))}
          </div>
        </section>
        <section className="gutter mx-auto max-w-[1400px]">
          <h2 className="mb-5 text-2xl font-bold">Frequently asked questions</h2>
          <div className="space-y-2">
            {QUESTIONS.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between bg-[#2d2d2d] p-5 text-lg hover:bg-[#414141] sm:p-6 sm:text-2xl [&::-webkit-details-marker]:hidden">{q}<Plus className="shrink-0 transition-transform group-open:rotate-45" size={34} /></summary>
                <p className="mt-px bg-[#2d2d2d] p-5 text-lg sm:p-6 sm:text-2xl">{a}</p>
              </details>
            ))}
          </div>
          <div className="space-y-4 pt-14 text-center"><p>Ready to watch? Enter your email to create your account.</p><GetStarted /></div>
        </section>
      </div>
      <footer className="gutter border-t border-curtain py-8 text-sm text-dim">Reelhouse is a portfolio project and is not connected to Netflix.</footer>
    </div>
  );
}
