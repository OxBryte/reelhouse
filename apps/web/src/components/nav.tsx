"use client";
import { Bookmark, CircleUser, Clapperboard, Clock, House, LogOut, Search, SlidersHorizontal, Users, Tv } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/actions";
import { Avatar } from "./avatar";
import { Logo } from "./logo";

const LINKS = [
  { href: "/browse", label: "Home", Icon: House },
  { href: "/showtime", label: "Showtime", Icon: Clock },
  { href: "/films", label: "Films", Icon: Clapperboard },
  { href: "/my-list", label: "My List", Icon: Bookmark },
  { href: "/search", label: "Search", Icon: Search },
];

export function Nav({ name, avatar, kids, studio = false }: { name: string; avatar: number; kids: boolean; studio?: boolean }) {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 24);
    const onClick = (e: MouseEvent) => { if (menu.current && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && menu.current) menu.current.open = false; };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("click", onClick);
    addEventListener("keydown", onKey);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("click", onClick); removeEventListener("keydown", onKey); };
  }, []);
  return (
    <>
      <header className={`gutter fixed inset-x-0 top-0 z-30 flex h-16 items-center gap-8 transition-colors duration-300 ${solid ? "bg-house" : "bg-gradient-to-b from-black/80 to-transparent"}`}>
        <Link href="/browse"><Logo /></Link>
        <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
          {LINKS.filter((l) => l.href !== "/search").map(({ href, label }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-2.5 text-sm hover:text-dim ${path === href ? "font-bold text-white" : "text-[#e5e5e5]"}`}>{label}</Link>
          ))}
        </nav>
        <Link href="/search" aria-label="Search" className="ml-auto hidden size-11 place-items-center md:grid"><Search size={24} /></Link>
        <details ref={menu} className="relative ml-auto md:-ml-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden" aria-label={`Account menu for ${name}`}>
            {kids && <span className="rounded-full bg-screen/15 px-2 py-0.5 text-xs font-semibold">Kids</span>}
            <Avatar index={avatar} />
          </summary>
          <div className="absolute right-0 top-12 w-52 rounded-sm border border-white/15 bg-black/95 p-2 [&>*]:flex [&>*]:min-h-11 [&>*]:w-full [&>*]:items-center [&>*]:gap-3 [&>*]:rounded-lg [&>*]:px-3">
            <p className="font-semibold">{name}</p>
            <Link href="/profiles" className="hover:bg-curtain"><Users size={18} /> Switch profile</Link>
            {!kids && <Link href="/account" className="hover:bg-curtain"><CircleUser size={18} /> Account</Link>}
            <Link href="/tv" className="hover:bg-curtain"><Tv size={18} /> TV mode</Link>
            {studio && <Link href="/studio" className="hover:bg-curtain"><SlidersHorizontal size={18} /> Studio</Link>}
            <button onClick={() => signOut()} className="hover:bg-curtain"><LogOut size={18} /> Sign out</button>
          </div>
        </details>
      </header>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-curtain bg-house pb-[env(safe-area-inset-bottom)] md:hidden">
        {LINKS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-xs ${path === href ? "text-white" : "text-dim"}`}><Icon size={20} />{label}</Link>
        ))}
      </nav>
    </>
  );
}
