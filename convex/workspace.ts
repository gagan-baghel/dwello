import { query } from "./_generated/server";
import { requireUser } from "./lib/access";
import { workspaceLimits } from "./lib/capacity";
import { appError } from "./lib/errors";

export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireUser(ctx);
    // shortcut: cap the reactive snapshot; switch to per-screen pagination for larger portfolios.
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
        .take(workspaceLimits.properties + 1),
      ctx.db
        .query("units")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.units + 1),
      ctx.db
        .query("tenants")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.tenants + 1),
      ctx.db
        .query("leases")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.leases + 1),
      ctx.db
        .query("invoices")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.invoices + 1),
      ctx.db
        .query("payments")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.payments + 1),
      ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.tickets + 1),
      ctx.db
        .query("activity")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .order("desc")
        .take(30),
    ]);
    const records = {
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
    };
    for (const table of Object.keys(records) as (keyof typeof records)[]) {
      if (records[table].length > workspaceLimits[table]) {
        throw appError(
          "Your workspace exceeds the supported record capacity.",
          "WORKSPACE_LIMIT",
        );
      }
    }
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
