import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev server logs request URLs, and an emailed link carries its token.
  logging: { incomingRequests: { ignore: [/\/api\/auth\//, /\/signin\/link/] } },
};

export default nextConfig;
