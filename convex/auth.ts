import { z } from "zod";
import { v, type Infer } from "convex/values";
import type { DefaultFunctionArgs, RegisteredMutation } from "convex/server";
import { components, internal } from "./_generated/api";
import { mutation, type MutationCtx } from "./_generated/server";
import { setupConvexAuth } from "@convex-dev/auth/server";
import type { TokenBundle } from "@convex-dev/auth";
import { setupUsernamePassword } from "@convex-dev/auth/methods/username-password/server";
import { requireUser } from "./lib/access";
import { limitAuth, limitWorkspaceWrite } from "./lib/rateLimits";
import { input } from "./lib/validation";
import { appError } from "./lib/errors";
import { demoRole } from "./schema";

const auth = setupConvexAuth({
  component: components.auth,
  accessTokenTtlSeconds: 5 * 60,
  refreshInactivityTimeoutSeconds: 2 * 60 * 60,
  sessionMaxLifetimeSeconds: 12 * 60 * 60,
});
export const { isAuthenticated } = auth;

const passwordMethods = setupUsernamePassword(auth, {
  component: components.authPassword,
  usernameComponent: components.authUsername,
}).attachUserCallbacks({ createUser: internal.users.createUser });

// Use the pinned SDK's method builder to issue a session for a newly seeded demo user.
const demoMethod = auth.bindMethod<"demo", { role: Infer<typeof demoRole> }>({
  name: "demo",
  createUser: internal.seed.createDemoUser,
});

export const signInDemo: RegisteredMutation<
  "public",
  { role: Infer<typeof demoRole> },
  Promise<TokenBundle>
> = demoMethod.authMutation({
  args: { role: demoRole },
  handler: async (ctx, { role }): Promise<TokenBundle> => {
    if (process.env.DWELLO_REGISTRATION === "closed") {
      throw appError("Demo sign-in is currently disabled.");
    }
    await limitAuth(ctx, "demo");
    return ctx.convexAuth.completeSignUp({
      profile: { role },
      authenticatedBy: components.auth,
    });
  },
});

const credentials = { username: v.string(), password: v.string() };
const username = z.string().min(1).max(100, { error: "Username is too long." });
const existingPassword = z
  .string()
  .min(1)
  .max(100, { error: "Password is too long." });
const newPassword = existingPassword.min(12, {
  error: "Use a password with at least 12 characters.",
});
const sessionToken = z
  .string()
  .min(1)
  .max(512, { error: "Invalid session token." });

// The pinned Convex SDK attaches its handler at runtime. Keep this adapter in
// one place and export only guarded mutations, including for direct API calls.
function runAuthMethod<Args extends DefaultFunctionArgs, Result>(
  method: RegisteredMutation<"public", Args, Result>,
  ctx: MutationCtx,
  args: Args,
): Result {
  const registered = method as typeof method & {
    _handler: (ctx: MutationCtx, args: Args) => Result;
  };
  return registered._handler(ctx, args);
}

export const signUpWithUsernamePassword = mutation({
  args: credentials,
  handler: async (ctx, args) => {
    if (process.env.DWELLO_REGISTRATION === "closed") {
      throw appError("New accounts are currently disabled.");
    }
    input(username, args.username);
    input(newPassword, args.password);
    await limitAuth(ctx, "signUp");
    return runAuthMethod(passwordMethods.signUpWithUsernamePassword, ctx, args);
  },
});

export const signInWithUsernamePassword = mutation({
  args: credentials,
  handler: async (ctx, args) => {
    input(username, args.username);
    input(existingPassword, args.password);
    await limitAuth(ctx, "signIn");
    const result = await runAuthMethod(
      passwordMethods.signInWithUsernamePassword,
      ctx,
      args,
    );
    if (
      result.status === "error" &&
      result.userError.error === "USER_NOT_FOUND"
    ) {
      return {
        status: "error",
        userError: { error: "INVALID_CREDENTIALS" },
      } as const;
    }
    return result;
  },
});

export const changePassword = mutation({
  args: {
    currentPassword: v.string(),
    newPassword: v.string(),
    signOutOtherSessions: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    input(existingPassword, args.currentPassword);
    input(newPassword, args.newPassword);
    const userId = await requireUser(ctx);
    await limitWorkspaceWrite(ctx, userId, "passwordChange");
    return runAuthMethod(passwordMethods.changePassword, ctx, args);
  },
});

export const refreshSession = mutation({
  args: { refreshToken: v.string() },
  handler: async (ctx, args) => {
    input(sessionToken, args.refreshToken);
    await limitAuth(ctx, "refresh");
    return runAuthMethod(auth.refreshSession, ctx, args);
  },
});

export const signOut = mutation({
  args: { refreshToken: v.string() },
  handler: async (ctx, args) => {
    input(sessionToken, args.refreshToken);
    return runAuthMethod(auth.signOut, ctx, args);
  },
});
