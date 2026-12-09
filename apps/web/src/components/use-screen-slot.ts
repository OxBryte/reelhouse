"use client";
import { useEffect, useRef, useState } from "react";

export type Blocked = { screens: number; plan: string; watching: { profile: string; title: string }[] };
const CHECK_IN_MS = 30_000;

function deviceId() {
  try {
    let id = localStorage.getItem("rh_device");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("rh_device", id); }
    return id;
  } catch {
    return "no-storage-device";
  }
}

/**
 * Holds one of the plan's screens while the film plays. Returns who's in the way if
 * every screen is taken, and a retry for when someone stops.
 */
export function useScreenSlot(titleId: string, playing: boolean) {
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [attempt, setAttempt] = useState(0);
  const id = useRef<string>("");

  useEffect(() => {
    if (!playing) return;
    id.current ||= deviceId();
    let stop = false;
    const checkIn = async () => {
      const r = await fetch("/api/playing", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: id.current, titleId }),
      }).catch(() => null);
      if (stop || !r) return; // Offline: keep playing rather than punish a flaky connection.
      if (r.status === 409) setBlocked(await r.json());
      else if (r.ok) setBlocked(null);
    };
    void checkIn();
    const t = setInterval(checkIn, CHECK_IN_MS);
    return () => { stop = true; clearInterval(t); };
  }, [playing, titleId, attempt]);

  // Free the screen as soon as this page goes away.
  useEffect(() => {
    const release = () => {
      if (!id.current) return;
      navigator.sendBeacon("/api/playing", new Blob([JSON.stringify({ deviceId: id.current, titleId, stop: true })], { type: "application/json" }));
    };
    addEventListener("pagehide", release);
    return () => { removeEventListener("pagehide", release); release(); };
  }, [titleId]);

  return { blocked, retry: () => { setBlocked(null); setAttempt((n) => n + 1); } };
}
