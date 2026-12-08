import Image from "next/image";
import type { Title } from "@reelhouse/core/types";

export function Still({ title, sizes, priority = false }: { title: Pick<Title, "backdrop">; sizes: string; priority?: boolean }) {
  return title.backdrop ? (
    <Image src={title.backdrop} alt="" fill sizes={sizes} preload={priority} className="object-cover" />
  ) : (
    <span className="absolute inset-0 bg-curtain" />
  );
}
