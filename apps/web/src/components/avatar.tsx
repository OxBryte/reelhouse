export const AVATARS = ["#e8b708", "#e0559b", "#1f9e78", "#7d5fd3", "#2f84d8", "#d8372e"];
const FACES = ["M8 19q4 4 8 0", "M8 20h8", "M9 18q3 5 6 0z", "M8 21q4-4 8 0", "M10 20h4", "M8 18q4 6 8 0z"];

export function Avatar({ index, className = "size-9" }: { index: number; className?: string }) {
  const i = index % AVATARS.length;
  return (
    <svg viewBox="0 0 24 24" className={`${className} rounded`} aria-hidden>
      <rect width="24" height="24" fill={AVATARS[i]} />
      <circle cx="8" cy="11" r="1.7" fill="#ffffff" />
      <circle cx="16" cy="11" r="1.7" fill="#ffffff" />
      <path d={FACES[i]} transform="translate(0 -3)" fill={FACES[i].endsWith("z") ? "#ffffff" : "none"} stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
