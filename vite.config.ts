import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { securityHeaders } from "./config/securityHeaders.ts";

function productionSecurity(
  policy: string,
  headers: Record<string, string>,
): Plugin {
  return {
    name: "dwello-production-security",
    apply: "build",
    transformIndexHtml() {
      // Cover hosts that do not support the static _headers convention.
      return [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: policy },
          injectTo: "head-prepend",
        },
      ];
    },
    generateBundle() {
      const lines = Object.entries(headers).map(
        ([key, value]) => `  ${key}: ${value}`,
      );
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: ["/*", ...lines, ""].join("\n"),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const { policy, headers } = securityHeaders(env.VITE_CONVEX_URL ?? "");
  return {
    plugins: [react(), productionSecurity(policy, headers)],
    build: {
      // The production font policy only allows files served by the app.
      assetsInlineLimit: (path) =>
        path.endsWith(".woff2") ? false : undefined,
    },
    preview: { headers },
    test: { include: ["tests/**/*.test.ts"], environment: "node" },
  };
});
