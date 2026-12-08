"use client";
import { X } from "lucide-react";
import { useTransition } from "react";
import { removeProgress } from "@/lib/actions";

export function RemoveProgress({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <button className="icon-btn absolute right-1 top-1 !bg-house/80" disabled={pending} aria-label={`Remove ${name} from Continue watching`} onClick={() => start(() => removeProgress(id))}>
      <X size={18} />
    </button>
  );
}
