"use client";
import { Activity, Clapperboard, Cog, LayoutDashboard, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/studio", label: "Overview", icon: LayoutDashboard },
  { href: "/studio/films", label: "Library", icon: Clapperboard },
  { href: "/studio/jobs", label: "Conversions", icon: Cog },
  { href: "/studio/members", label: "Members", icon: Users },
  { href: "/studio/activity", label: "Activity", icon: Activity },
];

export function StudioNav() {
  const path = usePathname();
  return (
    <nav aria-label="Studio" className="no-bar flex gap-1 overflow-x-auto lg:flex-col">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const on = href === "/studio" ? path === href : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center gap-3 rounded-md px-3 font-medium transition-colors ${on ? "bg-screen/10 text-screen" : "text-dim hover:bg-screen/5 hover:text-screen"}`}>
            <Icon size={18} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
