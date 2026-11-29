import { z } from "zod";
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireWriteUser, owned, log } from "./lib/access";
import { lastOccupiedDay, overlaps } from "./lib/rules";
import { appError } from "./lib/errors";
import { reserveRecords } from "./lib/capacity";
import {
  amountField,
  dateField,
  dueDayField,
  input,
  notesField,
} from "./lib/validation";

const leaseFields = z
  .object({
    startDate: dateField,
    endDate: dateField,
    rent: amountField(false),
    deposit: amountField(),
    dueDay: dueDayField,
    notes: notesField,
  })
  .refine((lease) => lease.endDate >= lease.startDate, {
    error: "The lease end must be on or after its start.",
  });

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
    const ownerId = await requireWriteUser(ctx);
    const fields = input(leaseFields, args);
    const unit = await owned(ctx, args.unitId, ownerId);
    const property = await owned(ctx, unit.propertyId, ownerId);
    const tenant = await owned(ctx, args.tenantId, ownerId);
    if (unit.unavailable || property.archived || tenant.archived)
      throw appError("Choose an available unit and an active tenant.");
    const leases = await ctx.db
      .query("leases")
      .withIndex("by_unit", (q) => q.eq("unitId", args.unitId))
      .collect();
    if (
      leases.some((lease) => {
        const occupiedThrough = lastOccupiedDay(lease);
        return (
          occupiedThrough !== undefined &&
          overlaps(
            fields.startDate,
            fields.endDate,
            lease.startDate,
            occupiedThrough,
          )
        );
      })
    )
      throw appError("This unit already has a lease during those dates.");
    await reserveRecords(ctx, ownerId, "leases");
    const id = await ctx.db.insert("leases", {
      ...fields,
      unitId: unit._id,
      tenantId: tenant._id,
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
  args: { id: v.id("leases"), endedOn: v.optional(v.string()) },
  handler: async (ctx, { id, endedOn }) => {
    const ownerId = await requireWriteUser(ctx);
    const lease = await owned(ctx, id, ownerId);
    if (lease.ended) return;
    const today = new Date().toISOString().slice(0, 10);
    if (lease.startDate > today) {
      if (endedOn !== undefined) {
        throw appError(
          "Cancel an upcoming term without a move-out date.",
          "INVALID_INPUT",
        );
      }
    } else {
      endedOn = input(
        dateField,
        endedOn ?? (lease.endDate < today ? lease.endDate : today),
      );
      if (
        endedOn < lease.startDate ||
        endedOn > lease.endDate ||
        endedOn > today
      ) {
        throw appError(
          "Choose a last occupied day within the lease term and no later than today.",
          "INVALID_INPUT",
        );
      }
    }
    await ctx.db.patch(id, { ended: true, endedOn });
    const tenant = await owned(ctx, lease.tenantId, ownerId);
    await log(
      ctx,
      ownerId,
      endedOn
        ? `Lease ended for ${tenant.name} on ${endedOn}. Existing invoices retained.`
        : `Upcoming lease cancelled for ${tenant.name}. Existing invoices retained.`,
      "lease",
    );
  },
});
