"use client";
import { useEffect, useState } from "react";
import { cueAt, parseThumbnailVtt, type ThumbCue } from "@reelhouse/core/media";

/** Loads a scrub-thumbnail track and returns a lookup from time to picture. */
export function useThumbnails(url: string | null) {
  const [cues, setCues] = useState<ThumbCue[]>([]);
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    fetch(url, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.text() : ""))
      .then((text) => {
        const list = parseThumbnailVtt(text, new URL(url, location.href).href);
        setCues(list);
        // Warm the first sheets so the first scrub already has pictures.
        [...new Set(list.map((c) => c.url))].slice(0, 2).forEach((src) => { new Image().src = src; });
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [url]);
  return (t: number) => cueAt(cues, t);
}
