import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  // ccusage is spawned as a child process, never imported, so the tracer
  // cannot see it. Ship the wrapper and the native binary with the API routes.
  outputFileTracingIncludes: {
    "/api/**": [
      "./node_modules/ccusage/**/*",
      "./node_modules/@ccusage/**/*",
    ],
  },
};

export default withNextIntl(nextConfig);
