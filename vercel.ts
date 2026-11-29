import { securityHeaders } from "./config/securityHeaders.ts";

const { headers } = securityHeaders(process.env.VITE_CONVEX_URL ?? "");

export const config = {
  framework: "vite",
  outputDirectory: "dist",
  rewrites: [{ source: "/(.*)", destination: "/index.html" }],
  headers: [
    {
      source: "/(.*)",
      headers: Object.entries(headers).map(([key, value]) => ({ key, value })),
    },
  ],
};
