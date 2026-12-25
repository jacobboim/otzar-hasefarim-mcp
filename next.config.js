/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The search data (data/search/*.db, ~550MB) is read at runtime via
  // node:sqlite from the serverless function's filesystem. Next.js's file
  // tracer doesn't see these reads (they're inside DatabaseSync, not a
  // static import), so without this they'd be silently dropped from the
  // deployed function bundle and every query would fail in production
  // with "no such table" / file-not-found. This mirrors the main
  // otzar-hasefarim site's own working deploy.
  outputFileTracingIncludes: {
    "/api/mcp": ["./data/**"],
  },
};

module.exports = nextConfig;
