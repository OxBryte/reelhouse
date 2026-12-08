export function Logo({ className = "text-3xl sm:text-4xl" }: { className?: string }) {
  return <span className={`font-[family-name:var(--font-mark)] leading-none tracking-wide text-bulb ${className}`}>REELHOUSE</span>;
}
