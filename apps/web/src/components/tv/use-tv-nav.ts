"use client";
import { useEffect } from "react";
import { nextFocus, tvKey, type Rect } from "@reelhouse/core/spatial";

const SELECTOR = "[data-tv]:not([disabled])";

const visible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};
const rectOf = (el: HTMLElement): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

/**
 * Arrow-key and remote navigation for everything inside `root` marked `data-tv`.
 * Items in a `data-tv-group` (a row, say) remember which one was focused, so going down
 * and back up lands where you were. Back calls `onBack`.
 */
export function useTvNavigation(root: React.RefObject<HTMLElement | null>, onBack: () => void) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const memory = new Map<string, HTMLElement>();
    const items = () => [...el.querySelectorAll<HTMLElement>(SELECTOR)].filter(visible);
    const show = (t: HTMLElement) => {
      t.focus({ preventScroll: true });
      t.scrollIntoView({ block: "nearest", inline: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };

    // Start somewhere sensible.
    const first = el.querySelector<HTMLElement>("[data-tv-autofocus]") ?? items()[0];
    if (first && !el.contains(document.activeElement)) first.focus({ preventScroll: true });

    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      const group = t.closest<HTMLElement>("[data-tv-group]")?.dataset.tvGroup;
      if (group) memory.set(group, t);
    };

    const onKey = (e: KeyboardEvent) => {
      const k = tvKey(e);
      if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = (e.target as HTMLElement).closest("input, textarea, select");
      if (k === "back") {
        if (typing && e.key === "Backspace") return;
        e.preventDefault();
        onBack();
        return;
      }
      if (k === "select") return; // Links and buttons handle Enter themselves.
      if (typing && (k === "left" || k === "right")) return;

      const all = items();
      const current = document.activeElement as HTMLElement | null;
      if (!current || !all.includes(current)) {
        if (all[0]) { e.preventDefault(); show(all[0]); }
        return;
      }
      e.preventDefault();
      const others = all.filter((x) => x !== current);
      const i = nextFocus(rectOf(current), others.map(rectOf), k);
      if (i < 0) return;
      let target = others[i];
      // Coming into another row: go back to where you were in it.
      const from = current.closest<HTMLElement>("[data-tv-group]")?.dataset.tvGroup;
      const to = target.closest<HTMLElement>("[data-tv-group]")?.dataset.tvGroup;
      if ((k === "up" || k === "down") && to && to !== from) {
        const remembered = memory.get(to);
        if (remembered?.isConnected && visible(remembered)) target = remembered;
      }
      show(target);
    };

    el.addEventListener("focusin", onFocus);
    addEventListener("keydown", onKey);
    return () => {
      el.removeEventListener("focusin", onFocus);
      removeEventListener("keydown", onKey);
    };
  }, [root, onBack]);
}
