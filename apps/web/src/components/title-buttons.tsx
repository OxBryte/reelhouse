"use client";
import { Check, Heart, Plus, ThumbsDown, ThumbsUp } from "lucide-react";
import { useTransition, useState } from "react";
import { rate, setInList } from "@/lib/actions";
import { useSaved } from "./saved";

export function ListButton({ id }: { id: string }) {
  const { saved: ids, setSaved: put } = useSaved();
  const saved = ids.has(id);
  const setSaved = (on: boolean) => put(id, on);
  const [, start] = useTransition();
  return (
    <button
      className="icon-btn" aria-pressed={saved} aria-label="My List" title={saved ? "Remove from My List" : "Add to My List"}
      onClick={() => {
        const next = !saved;
        setSaved(next);
        start(async () => { try { await setInList(id, next); } catch { setSaved(!next); } });
      }}
    >
      {saved ? <Check size={20} /> : <Plus size={20} />}
    </button>
  );
}

const CHOICES = [
  { value: -1, label: "Not for me", Icon: ThumbsDown },
  { value: 1, label: "I like this", Icon: ThumbsUp },
  { value: 2, label: "Love this", Icon: Heart },
];

export function RateButtons({ id, initial }: { id: string; initial: number }) {
  const [value, setValue] = useState(initial);
  const [, start] = useTransition();
  return (
    <div className="flex gap-2">
      {CHOICES.map(({ value: v, label, Icon }) => (
        <button
          key={v} className={`icon-btn ${value === v ? "!bg-white text-black" : ""}`} aria-pressed={value === v} aria-label={label} title={label}
          onClick={() => {
            const before = value, next = value === v ? 0 : v;
            setValue(next);
            start(async () => { try { await rate(id, next); } catch { setValue(before); } });
          }}
        >
          <Icon size={19} />
        </button>
      ))}
    </div>
  );
}
