"use client";
import { useEffect, useRef, useState } from "react";
import { clockOffset, type ClockSample } from "@reelhouse/core/party";
import type { WireMember, WireMessage, WireState } from "@/lib/party";

export type Burst = { id: string; emoji: string; name: string; x: number };
export type PartyAction =
  | { type: "play" | "pause" | "seek"; position: number }
  | { type: "chat"; body: string; at?: number }
  | { type: "react"; emoji: string; at?: number }
  | { type: "settings"; anyoneControls: boolean }
  | { type: "end" } | { type: "leave" };

const CLOCK_EVERY_MS = 60_000;

/**
 * The live connection to a party: its playback state, people and chat, plus the gap
 * between this device's clock and the server's.
 */
export function useParty(code: string, myName: string) {
  const url = `/api/party/${code}`;
  const [state, setState] = useState<WireState | null>(null);
  const [members, setMembers] = useState<WireMember[]>([]);
  const [messages, setMessages] = useState<WireMessage[]>([]);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [ended, setEnded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const offset = useRef(0);
  const rev = useRef(-1);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = (text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3500);
  };

  // Same or newer only: an older update arriving late must not undo a newer one.
  const apply = (s: WireState) => {
    if (s.rev < rev.current) return false;
    rev.current = s.rev;
    setState(s);
    return true;
  };

  useEffect(() => {
    let stop = false;
    const sample = async () => {
      const samples: ClockSample[] = [];
      for (let i = 0; i < 5 && !stop; i++) {
        const sent = Date.now();
        const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"type":"time"}' }).catch(() => null);
        const received = Date.now();
        if (r?.ok) samples.push({ sent, received, server: (await r.json()).server });
      }
      if (samples.length) offset.current = clockOffset(samples);
    };
    void sample();
    const t = setInterval(sample, CLOCK_EVERY_MS);
    return () => { stop = true; clearInterval(t); };
  }, [url]);

  useEffect(() => {
    const es = new EventSource(url);
    const on = <T,>(name: string, fn: (data: T) => void) => es.addEventListener(name, (e) => fn(JSON.parse((e as MessageEvent).data)));
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    on<{ state: WireState; members: WireMember[]; messages: WireMessage[]; ended: boolean }>("snapshot", (d) => {
      rev.current = -1;
      apply(d.state);
      setMembers(d.members);
      setMessages(d.messages);
      setEnded(d.ended);
      setConnected(true);
    });
    on<{ state: WireState }>("state", ({ state: s }) => {
      if (apply(s) && s.by && s.by !== myName) flash(`${s.by} ${s.playing ? "pressed play" : "paused"}`);
    });
    on<{ members: WireMember[] }>("members", (d) => setMembers(d.members));
    on<{ message: WireMessage }>("message", ({ message: m }) => {
      if (m.kind === "reaction") {
        const b = { id: m.id, emoji: m.body, name: m.name ?? "", x: 10 + Math.random() * 80 };
        setBursts((all) => [...all.slice(-20), b]);
        setTimeout(() => setBursts((all) => all.filter((x) => x.id !== b.id)), 3200);
      } else {
        setMessages((all) => (all.some((x) => x.id === m.id) ? all : [...all.slice(-199), m]));
      }
    });
    on<{ server: number; state: WireState | null }>("ping", (d) => { if (d.state) apply(d.state); });
    on("ended", () => setEnded(true));
    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reconnects only when the party changes
  }, [url]);

  const send = async (a: PartyAction) => {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
    if (!r) { flash("You’re offline. Trying again when you’re back."); return false; }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { flash(body.error ?? "That didn’t work"); return false; }
    if (body.state) apply(body.state);
    return true;
  };

  /** Server time now, in ms. */
  const serverNow = () => Date.now() + offset.current;

  return { state, members, messages, bursts, ended, connected, notice, send, serverNow, flash };
}
