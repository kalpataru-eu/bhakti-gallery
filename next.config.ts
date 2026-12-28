import type { NextConfig } from "next";
import { version } from "./package.json";

// Vercel names the commit it builds; a developer's copy says it is local.
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "локална";

const nextConfig: NextConfig = {
  env: { APP_VERSION: `${version} (${commit})` },
  // A phone may open a developer's copy through this host (docs/DEVELOPMENT.md).
  allowedDevOrigins: process.env.DEV_HOST ? [process.env.DEV_HOST.split(":")[0]] : [],
  // Its button would cover the page on a phone.
  devIndicators: process.env.DEV_HOST ? false : undefined,
  // The dev server logs request URLs, and an emailed link carries its token.
  logging: { incomingRequests: { ignore: [/\/api\/auth\//, /\/signin\/link/] } },
};

export default nextConfig;
