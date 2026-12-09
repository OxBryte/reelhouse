import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The end-to-end tests build into their own folder, so they can run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Its generated route types go in a tsconfig of their own, so the two builds' types never clash.
  typescript: process.env.NEXT_DIST_DIR ? { tsconfigPath: "tsconfig.e2e.json" } : undefined,
  devIndicators: false,
  // Subtitle uploads in the studio are capped at 2 MB; leave room for the rest of the form.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  images: { remotePatterns: [{ protocol: "https", hostname: "image.tmdb.org", pathname: "/t/p/**" }] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
