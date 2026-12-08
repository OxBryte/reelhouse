"use client";
import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const ref = useRef<HTMLDialogElement>(null);
  const open = path.startsWith("/title/");
  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    if (!el.open) el.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; };
  }, [open]);
  // Show each new title from its top.
  useEffect(() => { ref.current?.scrollTo(0, 0); }, [path]);
  if (!open) return null;
  return (
    <dialog
      ref={ref} aria-labelledby="title-name"
      onCancel={(e) => { e.preventDefault(); router.back(); }}
      onClick={(e) => { if (e.target === e.currentTarget) router.back(); }}
      className="m-auto max-h-[94dvh] w-[min(900px,96vw)] max-w-none overflow-y-auto rounded-lg bg-velvet text-screen backdrop:bg-black/70"
    >
      <div className="sticky top-0 z-10 h-0">
        <button className="icon-btn absolute right-3 top-3 !bg-house/80" onClick={() => router.back()} aria-label="Close"><X size={20} /></button>
      </div>
      {children}
    </dialog>
  );
}
