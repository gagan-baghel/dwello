import { query } from "./_generated/server";
import { requireUser } from "./lib/access";

export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireUser(ctx);
    // shortcut: a single reactive snapshot suits small portfolios; paginate per screen for thousands of records.
    const [
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
      activity,
    ] = await Promise.all([
      ctx.db
        .query("properties")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("units")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("tenants")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("leases")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("invoices")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("payments")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect(),
      ctx.db
        .query("activity")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .order("desc")
        .take(30),
    ]);
    return {
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
      activity,
    };
  },
});
