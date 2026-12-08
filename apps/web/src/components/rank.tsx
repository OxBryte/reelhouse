/** The big outlined number beside a Top 10 poster. */
export function Rank({ n, fill = "#141414", stroke = "#6b6b6b" }: { n: number; fill?: string; stroke?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 150" className="-mr-[9%] w-1/2 shrink-0 overflow-visible">
      <text x="100" y="147" textAnchor="end" fontSize="190" fontWeight="900" letterSpacing={n > 9 ? "-18" : "0"} fill={fill} stroke={stroke} strokeWidth="7" strokeLinejoin="round" paintOrder="stroke"
        textLength={n > 9 ? 112 : undefined} lengthAdjust="spacingAndGlyphs">{n}</text>
    </svg>
  );
}
