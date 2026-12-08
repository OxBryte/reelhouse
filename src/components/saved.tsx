"use client";
import { createContext, useContext, useState } from "react";

type Saved = { saved: Set<string>; setSaved: (id: string, on: boolean) => void };
const Context = createContext<Saved>({ saved: new Set(), setSaved: () => {} });
export const useSaved = () => useContext(Context);

/** One shared copy of My List, so every card and button agrees straight away. */
export function SavedProvider({ initial, children }: { initial: string[]; children: React.ReactNode }) {
  const [saved, set] = useState(() => new Set(initial));
  const setSaved = (id: string, on: boolean) =>
    set((all) => {
      const next = new Set(all);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  return <Context value={{ saved, setSaved }}>{children}</Context>;
}
