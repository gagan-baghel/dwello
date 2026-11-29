import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { appError } from "./errors";

// Bound the size of the reactive workspace snapshot for small portfolios.
export const workspaceLimits = {
  properties: 40,
  units: 120,
  tenants: 140,
  leases: 200,
  invoices: 1440,
  payments: 2280,
  tickets: 180,
};

type WorkspaceTable = keyof typeof workspaceLimits;

export async function reserveRecords(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  table: WorkspaceTable,
  count = 1,
) {
  if (count === 0) return;
  const limit = workspaceLimits[table];
  const usage = await ctx.db
    .query("workspaceUsage")
    .withIndex("by_owner_table", (q) =>
      q.eq("ownerId", ownerId).eq("table", table),
    )
    .unique();
  // Initialize from existing records on the first write, including any demo seed.
  const existing =
    usage?.count ??
    (
      await ctx.db
        .query(table)
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(limit)
    ).length;
  if (existing + count > limit) {
    throw appError(
      `This workspace supports up to ${limit} ${table}.`,
      "WORKSPACE_LIMIT",
    );
  }
  if (usage) {
    await ctx.db.patch(usage._id, { count: existing + count });
  } else {
    await ctx.db.insert("workspaceUsage", {
      ownerId,
      table,
      count: existing + count,
    });
  }
}
