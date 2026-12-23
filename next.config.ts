import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Puts titles and `noindex` in the head for every visitor. By default only bots
  // on Next.js's own list get that, and it leaves out some chat apps.
  htmlLimitedBots: /.*/,
};

export default nextConfig;
