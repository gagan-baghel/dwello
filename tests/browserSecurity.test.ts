import { describe, expect, it } from "vitest";
import { securityHeaders } from "../config/securityHeaders";
import { csvCell } from "../src/lib/utils";

describe("browser and export protections", () => {
  it("restricts script execution and connects only to the configured Convex deployment", () => {
    const { policy, headers } = securityHeaders(
      "https://dwello-test.convex.cloud",
    );
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain(
      "connect-src 'self' https://dwello-test.convex.cloud wss://dwello-test.convex.cloud",
    );
    expect(headers["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(() => securityHeaders("file:///path")).toThrow(
      "must be an HTTP or HTTPS URL",
    );
  });

  it("escapes CSV quoting and prefixes formula-like cells, including leading whitespace", () => {
    expect(csvCell('Morgan, "Alex"')).toBe('"Morgan, ""Alex"""');
    expect(csvCell("  =2+2")).toBe('"\'  =2+2"');
    expect(csvCell("＝2+2")).toBe('"\'＝2+2"');
    expect(csvCell(2500)).toBe('"2500"');
  });
});
