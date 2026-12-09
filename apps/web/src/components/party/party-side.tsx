"use client";
import { Check, Crown, Link2, Send, Tv } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { REACTIONS } from "@reelhouse/core/party";
import { timecode } from "@reelhouse/core/format";
import { Avatar } from "../avatar";
import type { useParty } from "./use-party";

type Props = {
  code: string; me: string; hostId: string | null; anyoneControls: boolean;
  party: ReturnType<typeof useParty>;
  /** Where this viewer is in the film, to stamp messages with. */
  position: () => number;
};

export function PartySide({ code, me, hostId, anyoneControls, party, position }: Props) {
  const { members, messages, send, ended } = party;
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const isHost = hostId === me;

  // Keep the newest message in view, unless the viewer has scrolled up to read.
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 120) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const invite = async () => {
    await navigator.clipboard.writeText(`${location.origin}/party/${code}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    if (!(await send({ type: "chat", body, at: position() }))) setText(body);
  };

  return (
    <aside aria-label="Party" className="flex max-h-[70vh] w-full flex-col border-t border-screen/10 bg-house lg:max-h-none lg:w-96 lg:border-l lg:border-t-0">
      <div className="space-y-3 border-b border-screen/10 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-dim">Party code</p>
            <p className="font-mono text-lg font-bold tracking-[0.2em]">{code}</p>
          </div>
          <button className="btn btn-soft !min-h-10 text-sm" onClick={invite}>{copied ? <><Check size={16} /> Copied</> : <><Link2 size={16} /> Copy invite</>}</button>
        </div>
        <ul aria-label="People here" className="flex flex-wrap gap-3">
          {members.map((m) => (
            <li key={m.profileId} className={`flex items-center gap-2 rounded-full bg-screen/5 py-1 pl-1 pr-3 text-sm ${m.here ? "" : "opacity-40"}`} title={m.here ? undefined : "Away"}>
              <Avatar index={m.avatar} className="size-7" />
              <span>{m.name}{m.profileId === me && " (you)"}</span>
              {m.host && <Crown size={14} className="text-amber-300" aria-label="Host" />}
              {m.remote && !anyoneControls && <Tv size={14} className="text-sky-300" aria-label="Has the remote" />}
            </li>
          ))}
        </ul>
        {isHost && !ended && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={anyoneControls} onChange={(e) => void send({ type: "settings", anyoneControls: e.target.checked })} className="size-4 accent-bulb" />
              Everyone can play and pause
            </label>
            {confirmEnd
              ? <span className="flex gap-2"><button className="font-semibold text-alarm" onClick={() => void send({ type: "end" })}>End for everyone</button><button className="text-dim" onClick={() => setConfirmEnd(false)}>Cancel</button></span>
              : <button className="text-dim hover:text-screen" onClick={() => setConfirmEnd(true)}>End party</button>}
          </div>
        )}
      </div>

      <ol ref={list} aria-label="Chat" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && <li className="text-center text-sm text-dim">Say hello. Messages show who said what and when in the film.</li>}
        {messages.map((m) => m.kind === "system" ? (
          <li key={m.id} className="text-center text-xs text-dim">{m.body}</li>
        ) : (
          <li key={m.id} className="flex gap-2">
            <Avatar index={m.avatar ?? 0} className="mt-0.5 size-7 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-dim"><span className="font-semibold text-screen">{m.name ?? "Someone"}</span>{m.at != null && <> · {timecode(m.at)}</>}</p>
              <p className="break-words">{m.body}</p>
            </div>
          </li>
        ))}
      </ol>

      {ended ? <p className="border-t border-screen/10 p-4 text-center text-sm text-dim">The chat closed when the party ended.</p> : (
      <div className="space-y-3 border-t border-screen/10 p-4">
        <div className="flex justify-between" role="group" aria-label="React">
          {REACTIONS.map((r) => (
            <button key={r} className="grid size-10 place-items-center rounded-full text-2xl transition hover:scale-125 hover:bg-screen/10" onClick={() => void send({ type: "react", emoji: r, at: position() })} aria-label={`React ${r}`}>{r}</button>
          ))}
        </div>
        <form onSubmit={submit} className="flex gap-2">
          <label className="sr-only" htmlFor="party-chat">Message</label>
          <input id="party-chat" value={text} onChange={(e) => setText(e.target.value)} maxLength={280} autoComplete="off" placeholder="Say something" className="field !min-h-11 flex-1" />
          <button className="icon-btn !size-11" aria-label="Send" disabled={!text.trim()}><Send size={18} /></button>
        </form>
      </div>
      )}
    </aside>
  );
}
