import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Subtitle uploads in the studio are capped at 2 MB; leave room for the rest of the form.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  images: { remotePatterns: [{ protocol: "https", hostname: "image.tmdb.org", pathname: "/t/p/**" }] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
