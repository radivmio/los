import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Keep visited routes in the client cache so revisiting a page feels
    // instant instead of refetching the server render on every click.
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
};

export default nextConfig;
