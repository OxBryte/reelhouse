import Link from "next/link";
export default function NotFound() {
  return (
    <main className="gutter grid min-h-dvh place-content-center gap-5 text-center">
      <h1 className="text-5xl font-extrabold">This reel is missing</h1>
      <p className="text-dim">The page or title you asked for isn’t here, or isn’t available on this profile.</p>
      <div><Link href="/browse" className="btn btn-main">Back to Reelhouse</Link></div>
    </main>
  );
}
