"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export function Row({ name, children, ranked = false }: { name: string; children: React.ReactNode; ranked?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: true, right: true, page: 0, pages: 1 });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const right = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
    const pages = Math.max(1, Math.ceil((el.scrollWidth - 8) / el.clientWidth));
    setView({ left: el.scrollLeft < 8, right, pages, page: right ? pages - 1 : Math.round(el.scrollLeft / el.clientWidth) });
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, [measure]);
  const move = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.9, behavior: "smooth" });
  const arrow = "absolute inset-y-0 z-10 hidden w-[clamp(1rem,4vw,3.5rem)] place-items-center bg-black/50 opacity-0 transition-opacity hover:bg-black/70 focus-visible:opacity-100 group-hover/row:opacity-100 md:grid";
  return (
    <section className="group/row">
      <div className="gutter mb-2 flex items-end justify-between">
        <h2 className="text-lg font-bold text-[#e5e5e5] sm:text-[1.4rem]">{name}</h2>
        {view.pages > 1 && (
          <div aria-hidden className="hidden gap-0.5 opacity-0 group-hover/row:opacity-100 md:flex">
            {Array.from({ length: view.pages }, (_, i) => <span key={i} className={`h-0.5 w-3 ${i === view.page ? "bg-[#aaa]" : "bg-[#4d4d4d]"}`} />)}
          </div>
        )}
      </div>
      <div className="relative">
        {!view.left && <button className={`${arrow} left-0`} onClick={() => move(-1)} aria-label={`Scroll ${name} back`}><ChevronLeft size={36} /></button>}
        <div ref={ref} onScroll={measure} className={`gutter no-bar relative flex snap-x gap-1.5 overflow-x-auto [scroll-padding-inline:clamp(1rem,4vw,3.5rem)] *:shrink-0 *:snap-start ${ranked ? "*:w-[46vw] sm:*:w-[250px]" : "*:w-[43vw] sm:*:w-[30vw] lg:*:w-[calc((100vw-7.5rem)/5)] 2xl:*:w-[calc((100vw-8rem)/6)]"}`}>
          {children}
        </div>
        {!view.right && <button className={`${arrow} right-0`} onClick={() => move(1)} aria-label={`Scroll ${name} forward`}><ChevronRight size={36} /></button>}
      </div>
    </section>
  );
}
