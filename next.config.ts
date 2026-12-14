import type { NextConfig } from "next";

// Hostnames (without protocol) that may load dev assets, e.g. your ngrok tunnel.
const devOrigins = [process.env.NGROK_URL, process.env.NEXT_PUBLIC_APP_URL]
  .flatMap((url) => {
    try {
      return url ? [new URL(url).hostname] : [];
    } catch {
      return [];
    }
  })
  .filter((host) => host !== "localhost");

const nextConfig: NextConfig = {
  allowedDevOrigins: devOrigins,
  // `NEXT_OUTPUT=standalone` (used by the Dockerfile) emits a self-contained server in .next/standalone.
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? {
        output: "standalone" as const,
        // Prisma's query engine is a native file that Next's tracer does not see on its own.
        outputFileTracingIncludes: {
          "/**": ["./src/generated/prisma/**/*.node"],
        },
      }
    : {}),
  // Lets verification builds use their own folder so they never overwrite a running `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  devIndicators: false,
  async redirects() {
    return [
      {
        source: "/",
        destination: "/workflows",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
