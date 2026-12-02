import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { ConvexError } from "convex/values";

export const writeBurst = 20;
const rateLimiter = new RateLimiter(components.rateLimiter, {
  write: {
    kind: "token bucket",
    rate: 60,
    period: MINUTE,
    capacity: writeBurst,
  },
  invoiceRun: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 3 },
  passwordChange: { kind: "token bucket", rate: 5, period: HOUR, capacity: 3 },
  signUpIp: { kind: "token bucket", rate: 12, period: HOUR, capacity: 6 },
  signUpOverall: {
    kind: "token bucket",
    rate: 200,
    period: HOUR,
    capacity: 40,
  },
  demoIp: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 30 },
  demoOverall: {
    kind: "token bucket",
    rate: 120,
    period: MINUTE,
    capacity: 180,
  },
  signInIp: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 15 },
  signInOverall: {
    kind: "token bucket",
    rate: 600,
    period: MINUTE,
    capacity: 150,
  },
  refreshIp: { kind: "token bucket", rate: 180, period: MINUTE },
  refreshOverall: { kind: "token bucket", rate: 3000, period: MINUTE },
});

function limited(retryAfter: number) {
  const seconds = Math.max(1, Math.ceil(retryAfter / 1000));
  return new ConvexError({
    code: "RATE_LIMITED",
    message: `Too many requests. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`,
    retryAfterMs: retryAfter,
  });
}

export async function limitWorkspaceWrite(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  operation: "write" | "invoiceRun" | "passwordChange" = "write",
) {
  const result = await rateLimiter.limit(ctx, operation, { key: ownerId });
  if (!result.ok) throw limited(result.retryAfter);
}

export async function limitAuth(
  ctx: MutationCtx,
  operation: "signUp" | "signIn" | "demo" | "refresh",
) {
  const { ip } = await ctx.meta.getRequestMetadata();
  if (ip) {
    // Use request metadata provided by Convex rather than a client-supplied key.
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(ip),
    );
    const key = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    const keyed = await rateLimiter.limit(ctx, `${operation}Ip`, { key });
    if (!keyed.ok) throw limited(keyed.retryAfter);
  }
  const global = await rateLimiter.limit(ctx, `${operation}Overall`);
  if (!global.ok) throw limited(global.retryAfter);
}
