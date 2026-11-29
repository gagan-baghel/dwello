import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser, owned, log } from "./lib/access";
import { date, money, overlaps } from "./lib/rules";

export const create = mutation({
  args: {
    unitId: v.id("units"),
    tenantId: v.id("tenants"),
    startDate: v.string(),
    endDate: v.string(),
    rent: v.number(),
    deposit: v.number(),
    dueDay: v.number(),
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireUser(ctx);
    const unit = await owned(ctx, args.unitId, ownerId);
    const property = await owned(ctx, unit.propertyId, ownerId);
    const tenant = await owned(ctx, args.tenantId, ownerId);
    if (unit.unavailable || property.archived || tenant.archived)
      throw new Error("Choose an available unit and an active tenant.");
    date(args.startDate);
    date(args.endDate);
    money(args.rent, false);
    money(args.deposit);
    if (args.endDate < args.startDate)
      throw new Error("The lease end must be on or after its start.");
    if (!Number.isInteger(args.dueDay) || args.dueDay < 1 || args.dueDay > 28)
      throw new Error("Rent due day must be between 1 and 28.");
    const leases = await ctx.db
      .query("leases")
      .withIndex("by_unit", (q) => q.eq("unitId", args.unitId))
      .collect();
    if (
      leases.some(
        (l) =>
          !l.ended &&
          overlaps(args.startDate, args.endDate, l.startDate, l.endDate),
      )
    )
      throw new Error("This unit already has a lease during those dates.");
    const id = await ctx.db.insert("leases", {
      ...args,
      notes: args.notes.trim().slice(0, 4000),
      ownerId,
      ended: false,
    });
    await log(
      ctx,
      ownerId,
      `New lease for ${tenant.name} · ${property.name}, ${unit.name}`,
      "lease",
    );
    return id;
  },
});

export const end = mutation({
  args: { id: v.id("leases") },
  handler: async (ctx, { id }) => {
    const ownerId = await requireUser(ctx);
    const lease = await owned(ctx, id, ownerId);
    if (lease.ended) return;
    await ctx.db.patch(id, { ended: true });
    const tenant = await owned(ctx, lease.tenantId, ownerId);
    await log(
      ctx,
      ownerId,
      `Lease ended for ${tenant.name}. Existing invoices retained.`,
      "lease",
    );
  },
});
