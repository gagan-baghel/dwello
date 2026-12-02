import { getAuthUserId } from "@convex-dev/auth/server";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id, TableNames } from "../_generated/dataModel";
import { appError } from "./errors";
import { limitWorkspaceWrite } from "./rateLimits";

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Id<"users">> {
  const id = await getAuthUserId(ctx);
  if (!id) throw appError("Please sign in to continue.", "UNAUTHENTICATED");
  return id;
}

export async function requireWriteUser(ctx: MutationCtx) {
  const ownerId = await requireUser(ctx);
  const user = await ctx.db.get(ownerId);
  requireManager(user);
  await limitWorkspaceWrite(ctx, ownerId);
  if (!user?.initialized) {
    throw appError("Set up your workspace before adding records.", "CONFLICT");
  }
  return ownerId;
}

export function requireManager(user: Doc<"users"> | null) {
  if (user?.demoRole === "tenant" || user?.demoRole === "broker") {
    throw appError("This action requires an owner workspace.", "FORBIDDEN");
  }
}

export async function owned<T extends Exclude<TableNames, "users">>(
  ctx: QueryCtx | MutationCtx,
  id: Id<T>,
  ownerId: Id<"users">,
) {
  const record = await ctx.db.get(id);
  if (!record || !("ownerId" in record) || record.ownerId !== ownerId)
    throw appError("Record not found.", "NOT_FOUND");
  return record;
}

export async function demoTenantHome(
  ctx: QueryCtx | MutationCtx,
  user: Doc<"users"> | null,
) {
  if (user?.demoRole !== "tenant" || !user.demoTenantId) {
    throw appError("This action requires a tenant demo.", "FORBIDDEN");
  }
  const { _id: ownerId, demoTenantId } = user;
  const lease = await ctx.db
    .query("leases")
    .withIndex("by_tenant", (q) => q.eq("tenantId", demoTenantId))
    .filter((q) => q.eq(q.field("ownerId"), ownerId))
    .first();
  if (!lease) throw appError("No sample lease found.", "NOT_FOUND");
  const unit = await owned(ctx, lease.unitId, ownerId);
  const property = await owned(ctx, unit.propertyId, ownerId);
  return { lease, unit, property };
}

export async function log(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  text: string,
  type: string,
) {
  await ctx.db.insert("activity", {
    ownerId,
    text,
    type,
    createdAt: Date.now(),
  });
}
