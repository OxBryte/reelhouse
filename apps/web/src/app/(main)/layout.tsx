import { SavedProvider } from "@/components/saved";
import { Nav } from "@/components/nav";
import { requireProfile } from "@/lib/session";
import { getList } from "@/lib/titles";
import { tmdbEnabled } from "@/lib/tmdb";

export default async function MainLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const profile = await requireProfile();
  const saved = await getList(profile.id);
  return (
    <SavedProvider key={profile.id} initial={saved}>
    <div className="flex min-h-dvh flex-col">
      <Nav name={profile.name} avatar={profile.avatar} kids={profile.kids} />
      <div className="flex-1 pb-16">{children}</div>
      <footer className="gutter space-y-2 border-t border-curtain pb-28 pt-8 text-sm text-dim md:pb-8">
        <p>Reelhouse is a portfolio project. Every full film here is in the public domain or under a Creative Commons licence.</p>
        {tmdbEnabled && <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>}
      </footer>
      {modal}
    </div>
    </SavedProvider>
  );
}
