import { TvHome } from "@/components/tv/tv-home";
import { getTvRows, requireTvViewer } from "@/lib/tv";

export default async function TvHomePage() {
  const { profile, access } = await requireTvViewer();
  if (!access.ok) return <NoPlan />;
  const rows = await getTvRows(profile);
  return <TvHome rows={rows} profile={{ name: profile.name }} />;
}

function NoPlan() {
  return (
    <main className="grid h-dvh place-items-center p-[6vw] text-center text-white">
      <div>
        <h1 className="font-mark text-[4vw] tracking-wide">Pick a plan to start watching</h1>
        <p className="mt-[1vw] text-[1.5vw] text-white/70">On your phone or computer, sign in and choose a plan. This screen will be ready after that.</p>
      </div>
    </main>
  );
}
