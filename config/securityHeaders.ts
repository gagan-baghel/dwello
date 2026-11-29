export function securityHeaders(convexUrl: string) {
  const connectSources = ["'self'"];
  if (convexUrl) {
    const endpoint = new URL(convexUrl);
    if (!["https:", "http:"].includes(endpoint.protocol)) {
      throw new Error("VITE_CONVEX_URL must be an HTTP or HTTPS URL.");
    }
    const websocket = new URL(endpoint.origin);
    websocket.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
    connectSources.push(endpoint.origin, websocket.origin);
  }

  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    // Dialog positioning and chart bars use inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connectSources.join(" ")}`,
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
  const headers = {
    "Content-Security-Policy": policy + "; frame-ancestors 'none'",
    "Strict-Transport-Security": "max-age=31536000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=()",
  };
  return { policy, headers };
}
