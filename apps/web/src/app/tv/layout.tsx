import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Reelhouse on TV", template: "%s · Reelhouse on TV" } };

/** TV mode has no site header or footer; each screen fills the TV. */
export default function TvLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#0b0b0b]">{children}</div>;
}
