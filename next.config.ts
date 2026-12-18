import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Emit a self-contained server bundle for the Electron shell (and any other
  // Node host). `next start` deployments keep working unchanged.
  output: "standalone",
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
