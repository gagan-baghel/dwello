import { z } from "zod";
import { v } from "convex/values";
import { internalMutation, query, mutation } from "./_generated/server";
import { requireUser, requireWriteUser } from "./lib/access";
import { appError } from "./lib/errors";
import { input, optionalEmailField, textField } from "./lib/validation";

const profileFields = z.object({
  name: textField("Name"),
  company: textField("Workspace name"),
  email: optionalEmailField,
});

export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async (ctx) => ctx.db.insert("users", {}),
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const id = await requireUser(ctx);
    return ctx.db.get(id);
  },
});

export const update = mutation({
  args: {
    name: v.string(),
    company: v.string(),
    email: v.string(),
    currency: v.union(
      v.literal("USD"),
      v.literal("INR"),
      v.literal("GBP"),
      v.literal("EUR"),
    ),
  },
  handler: async (ctx, args) => {
    const id = await requireWriteUser(ctx);
    const profile = input(profileFields, args);
    const user = await ctx.db.get(id);
    // Amounts belong to one currency. Never silently relabel an existing ledger.
    if (user?.currency && user.currency !== args.currency) {
      const invoice = await ctx.db
        .query("invoices")
        .withIndex("by_owner", (q) => q.eq("ownerId", id))
        .first();
      const lease = await ctx.db
        .query("leases")
        .withIndex("by_owner", (q) => q.eq("ownerId", id))
        .first();
      const unit = await ctx.db
        .query("units")
        .withIndex("by_owner", (q) => q.eq("ownerId", id))
        .first();
      const ticketWithCost = await ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", id))
        .filter((q) => q.gt(q.field("cost"), 0))
        .first();
      if (invoice || lease || unit || ticketWithCost)
        throw appError(
          "Currency cannot change after units or financial records have been added.",
        );
    }
    await ctx.db.patch(id, { ...profile, currency: args.currency });
  },
});
