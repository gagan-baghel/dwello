import { getAuthUserId } from "@convex-dev/auth/server";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Id, TableNames } from "../_generated/dataModel";

export async function requireUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Id<"users">> {
  const id = await getAuthUserId(ctx);
  if (!id) throw new Error("Please sign in to continue.");
  return id as Id<"users">;
}

export async function owned<T extends Exclude<TableNames, "users">>(
  ctx: QueryCtx | MutationCtx,
  id: Id<T>,
  ownerId: Id<"users">,
) {
  const record = await ctx.db.get(id);
  if (!record || !("ownerId" in record) || record.ownerId !== ownerId)
    throw new Error("Record not found.");
  return record;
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
