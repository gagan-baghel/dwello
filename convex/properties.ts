import { z } from "zod";
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireWriteUser, owned, log } from "./lib/access";
import { appError } from "./lib/errors";
import { hasOccupancyOnOrAfter } from "./lib/rules";
import { reserveRecords } from "./lib/capacity";
import {
  amountField,
  input,
  notesField,
  propertyImage,
  textField,
} from "./lib/validation";
import { propertyType } from "./schema";

const propertyFields = z.object({
  name: textField("Property name"),
  address: textField("Address"),
  city: textField("City"),
  image: propertyImage,
  notes: notesField,
});

const unitFields = z.object({
  name: textField("Unit name", 50),
  beds: z.int().min(0).max(100),
  baths: z.number().min(0).max(100).multipleOf(0.5),
  sqft: z.int().min(0).max(1_000_000),
  rent: amountField(),
});

export const save = mutation({
  args: {
    id: v.optional(v.id("properties")),
    name: v.string(),
    address: v.string(),
    city: v.string(),
    type: propertyType,
    image: v.string(),
    notes: v.string(),
  },
  handler: async (ctx, { id, ...args }) => {
    const ownerId = await requireWriteUser(ctx);
    const editing = id !== undefined;
    if (id) await owned(ctx, id, ownerId);
    const data = { type: args.type, ...input(propertyFields, args) };
    if (id) await ctx.db.patch(id, data);
    else {
      await reserveRecords(ctx, ownerId, "properties");
      id = await ctx.db.insert("properties", {
        ...data,
        ownerId,
        archived: false,
      });
    }
    await log(
      ctx,
      ownerId,
      `${data.name} ${editing ? "updated" : "added"}`,
      "property",
    );
    return id;
  },
});

export const archive = mutation({
  args: { id: v.id("properties"), archived: v.boolean() },
  handler: async (ctx, { id, archived }) => {
    const ownerId = await requireWriteUser(ctx);
    const property = await owned(ctx, id, ownerId);
    if (archived) {
      const today = new Date().toISOString().slice(0, 10);
      const units = await ctx.db
        .query("units")
        .withIndex("by_property", (q) => q.eq("propertyId", id))
        .collect();
      for (const unit of units) {
        const leases = await ctx.db
          .query("leases")
          .withIndex("by_unit", (q) => q.eq("unitId", unit._id))
          .collect();
        if (leases.some((lease) => hasOccupancyOnOrAfter(lease, today)))
          throw appError(
            "This property still has occupied units or upcoming leases.",
          );
      }
      const tickets = await ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect();
      if (tickets.some((t) => t.propertyId === id && t.status !== "Resolved"))
        throw appError(
          "Resolve maintenance requests before archiving this property.",
        );
    }
    await ctx.db.patch(id, { archived });
    await log(
      ctx,
      ownerId,
      `${property.name} ${archived ? "archived" : "restored"}`,
      "property",
    );
  },
});

export const saveUnit = mutation({
  args: {
    id: v.optional(v.id("units")),
    propertyId: v.id("properties"),
    name: v.string(),
    beds: v.number(),
    baths: v.number(),
    sqft: v.number(),
    rent: v.number(),
    unavailable: v.boolean(),
  },
  handler: async (ctx, { id, ...args }) => {
    const ownerId = await requireWriteUser(ctx);
    const fields = input(unitFields, args);
    const property = await owned(ctx, args.propertyId, ownerId);
    if (property.archived)
      throw appError("Restore this property before editing its units.");
    if (id) {
      const unit = await owned(ctx, id, ownerId);
      if (unit.propertyId !== args.propertyId)
        throw appError("A unit cannot be moved to another property.");
      if (args.unavailable) {
        const today = new Date().toISOString().slice(0, 10);
        const leases = await ctx.db
          .query("leases")
          .withIndex("by_unit", (q) => q.eq("unitId", unit._id))
          .collect();
        if (leases.some((lease) => hasOccupancyOnOrAfter(lease, today)))
          throw appError(
            "This unit is still occupied or has an upcoming lease.",
          );
      }
    }
    const { name } = fields;
    const siblings = await ctx.db
      .query("units")
      .withIndex("by_property", (q) => q.eq("propertyId", args.propertyId))
      .collect();
    if (
      siblings.some(
        (u) => u._id !== id && u.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw appError("A unit with this name already exists in the property.");
    const data = {
      ...fields,
      propertyId: args.propertyId,
      unavailable: args.unavailable,
    };
    if (id) await ctx.db.patch(id, data);
    else {
      await reserveRecords(ctx, ownerId, "units");
      id = await ctx.db.insert("units", { ...data, ownerId });
    }
    await log(ctx, ownerId, `${name} at ${property.name} saved`, "property");
    return id;
  },
});
