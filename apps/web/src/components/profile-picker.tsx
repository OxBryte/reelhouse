"use client";
import { Lock, Pencil, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { chooseProfile, deleteProfile, saveProfile, signOut } from "@/lib/actions";
import { Avatar, AVATARS } from "./avatar";
import { Logo } from "./logo";

type P = { id: string; name: string; avatar: number; kids: boolean };

/** `limit` is the plan's profile count; profiles past it (oldest first) are paused. */
export function ProfilePicker({ profiles, limit }: { profiles: P[]; limit: number }) {
  const [editing, setEditing] = useState<P | "new" | null>(null);
  const [managing, setManaging] = useState(false);
  const [pending, start] = useTransition();
  const form = editing ?? (profiles.length === 0 ? "new" : null);
  return (
    <div className="gutter flex min-h-dvh flex-col">
      <header className="flex h-20 items-center justify-between"><Logo /><button className="btn btn-soft" onClick={() => signOut()}>Sign out</button></header>
      <main className="m-auto w-full max-w-4xl pb-24 pt-8">
        {form ? (
          <ProfileForm key={form === "new" ? "new" : form.id} profile={form === "new" ? null : form} first={profiles.length === 0} avatar={profiles.length % AVATARS.length} onDone={() => setEditing(null)} />
        ) : (
          <>
            <h1 className="mb-12 text-center text-4xl font-medium sm:text-6xl">{managing ? "Manage profiles" : "Who’s watching?"}</h1>
            <ul className="flex flex-wrap justify-center gap-6 sm:gap-8">
              {profiles.map((p, i) => (
                <li key={p.id} className={!managing && i >= limit ? "opacity-50" : undefined}>
                  <button disabled={pending} className="group w-28 sm:w-36" onClick={() => (managing ? setEditing(p) : start(() => chooseProfile(p.id)))}>
                    <span className="relative block">
                      <Avatar index={p.avatar} className="w-full border-4 border-transparent group-hover:border-white" />
                      {managing && <span className="absolute inset-0 grid place-items-center rounded bg-black/50"><Pencil size={32} /></span>}
                      {!managing && i >= limit && <span className="absolute inset-0 grid place-items-center rounded bg-black/60"><Lock size={28} aria-label="Paused on your plan" /></span>}
                    </span>
                    <span className="mt-3 block truncate text-lg text-dim group-hover:text-white">{managing && <span className="sr-only">Edit </span>}{p.name}</span>
                    {p.kids && <span className="text-sm text-dim">Kids</span>}
                  </button>
                </li>
              ))}
              {profiles.length < limit && (
                <li><button className="w-28 sm:w-36" onClick={() => setEditing("new")}>
                  <span className="grid aspect-square w-full place-items-center rounded text-dim hover:bg-white hover:text-black"><Plus size={44} /></span>
                  <span className="mt-3 block text-lg text-dim">Add profile</span></button></li>
              )}
            </ul>
            <div className="mt-14 text-center"><button className="btn btn-line !px-8 uppercase tracking-widest" onClick={() => setManaging(!managing)}>{managing ? "Done" : "Manage profiles"}</button></div>
          </>
        )}
      </main>
    </div>
  );
}

function ProfileForm({ profile, first, avatar: startAvatar, onDone }: { profile: P | null; first: boolean; avatar: number; onDone: () => void }) {
  const [avatar, setAvatar] = useState(profile?.avatar ?? startAvatar);
  const [error, setError] = useState<string>();
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form className="mx-auto max-w-md space-y-7" onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      start(async () => { const r = await saveProfile({}, data); if (r.error) setError(r.error); else onDone(); });
    }}>
      <h1 className="text-4xl font-extrabold">{profile ? "Edit profile" : first ? "Make your first profile" : "Add a profile"}</h1>
      <input type="hidden" name="id" value={profile?.id ?? ""} /><input type="hidden" name="avatar" value={avatar} />
      <label className="block space-y-2"><span className="font-medium">Name</span><input name="name" required maxLength={20} defaultValue={profile?.name} className="field" /></label>
      <fieldset><legend className="mb-3 font-medium">Face</legend>
        <div className="flex flex-wrap gap-3">{AVATARS.map((c, i) => (
          <button key={c} type="button" aria-label={`Face ${i + 1}`} aria-pressed={avatar === i} onClick={() => setAvatar(i)} className={`rounded-lg p-1 ${avatar === i ? "ring-2 ring-bulb" : ""}`}><Avatar index={i} className="size-12" /></button>
        ))}</div></fieldset>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="kids" defaultChecked={profile?.kids} className="size-5 accent-[#e50914]" /><span>Kids profile <span className="text-dim">(only G and PG titles)</span></span></label>
      {error && <p role="alert" className="text-alarm">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn btn-play" disabled={pending}>{profile ? "Save profile" : "Add profile"}</button>
        {!first && <button type="button" className="btn btn-soft" onClick={onDone}>Cancel</button>}
        {profile && <button type="button" className="btn ml-auto text-alarm" disabled={pending} onClick={() => confirming ? start(async () => { await deleteProfile(profile.id); onDone(); }) : setConfirming(true)}>{confirming ? "Delete for good" : "Delete"}</button>}
      </div>
      {confirming && <p className="text-sm text-dim">This also removes {profile?.name}’s list, ratings and viewing progress.</p>}
    </form>
  );
}
