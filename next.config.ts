import type { NextConfig } from "next";
import { withPayload } from "@payloadcms/next/withPayload";
const config: NextConfig = {
  poweredByHeader: false,
  output: "standalone",
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/drizzle-kit/api.*",
      "./node_modules/pg-cloudflare/dist/**/*",
    ],
  },
  async redirects() {
    // The magazine is closed: old article, section and author links go to the charts.
    return [
      { source: "/news/:slug*", destination: "/", permanent: true },
      { source: "/sections/:path*", destination: "/", permanent: true },
      { source: "/sections", destination: "/", permanent: true },
      { source: "/authors/:path*", destination: "/", permanent: true },
      { source: "/called-it", destination: "/", permanent: true },
      { source: "/write-for-us", destination: "/", permanent: true },
      { source: "/put-us-on", destination: "/", permanent: true },
      { source: "/search", destination: "/", permanent: true },
      { source: "/standards", destination: "/about", permanent: true },
      { source: "/preview/:path*", destination: "/", permanent: false },
      { source: "/the-index", destination: "/", permanent: true },
      { source: "/charts", destination: "/", permanent: true },
      { source: "/the-index/:kind(actors|music)/:slug", destination: "/charts/:kind/:slug", permanent: true },
    ];
  },
  async rewrites() {
    // streampad.lumiereindex.com opens the StreamPad page instead of the charts.
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host" as const, value: "streampad.lumiereindex.com" }],
          destination: "/streampad-home",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
export default withPayload(config);
