import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  // The canvas's own breadcrumb pill lives bottom-left; move Next's dev-only
  // indicator out of that corner so they don't stack on top of each other.
  devIndicators: {
    position: "bottom-right",
  },
};

export default nextConfig;
