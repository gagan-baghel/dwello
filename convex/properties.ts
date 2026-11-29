import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser, owned, log } from "./lib/access";
import { clean, money } from "./lib/rules";
import { propertyType } from "./schema";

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
    const ownerId = await requireUser(ctx);
    const editing = id !== undefined;
    if (id) await owned(ctx, id, ownerId);
    if (!/^\/images\/(willow|parkside|cedar|westbrook)\.jpg$/.test(args.image))
      throw new Error("Choose an available property image.");
    const data = {
      ...args,
      name: clean(args.name, "Property name"),
      address: clean(args.address, "Address"),
      city: clean(args.city, "City"),
      notes: args.notes.trim().slice(0, 4000),
    };
    if (id) await ctx.db.patch(id, data);
    else
      id = await ctx.db.insert("properties", {
        ...data,
        ownerId,
        archived: false,
      });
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
    const ownerId = await requireUser(ctx);
    const property = await owned(ctx, id, ownerId);
    if (archived) {
      const units = await ctx.db
        .query("units")
        .withIndex("by_property", (q) => q.eq("propertyId", id))
        .collect();
      for (const unit of units) {
        const leases = await ctx.db
          .query("leases")
          .withIndex("by_unit", (q) => q.eq("unitId", unit._id))
          .collect();
        if (
          leases.some(
            (l) =>
              !l.ended && l.endDate >= new Date().toISOString().slice(0, 10),
          )
        )
          throw new Error(
            "End active and upcoming leases before archiving this property.",
          );
      }
      const tickets = await ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect();
      if (tickets.some((t) => t.propertyId === id && t.status !== "Resolved"))
        throw new Error(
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
    const ownerId = await requireUser(ctx);
    const property = await owned(ctx, args.propertyId, ownerId);
    if (property.archived)
      throw new Error("Restore this property before editing its units.");
    if (id) {
      const unit = await owned(ctx, id, ownerId);
      if (unit.propertyId !== args.propertyId)
        throw new Error("A unit cannot be moved to another property.");
      if (args.unavailable) {
        const leases = await ctx.db
          .query("leases")
          .withIndex("by_unit", (q) => q.eq("unitId", unit._id))
          .collect();
        if (
          leases.some(
            (l) =>
              !l.ended && l.endDate >= new Date().toISOString().slice(0, 10),
          )
        )
          throw new Error(
            "End this unit's leases before making it unavailable.",
          );
      }
    }
    const name = clean(args.name, "Unit name", 50);
    for (const n of [args.beds, args.baths, args.sqft])
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000)
        throw new Error("Unit dimensions must be valid non-negative numbers.");
    if (!Number.isInteger(args.beds) || !Number.isInteger(args.sqft))
      throw new Error("Bedrooms and floor area must be whole numbers.");
    money(args.rent);
    const siblings = await ctx.db
      .query("units")
      .withIndex("by_property", (q) => q.eq("propertyId", args.propertyId))
      .collect();
    if (
      siblings.some(
        (u) => u._id !== id && u.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw new Error("A unit with this name already exists in the property.");
    const data = { ...args, name };
    if (id) await ctx.db.patch(id, data);
    else id = await ctx.db.insert("units", { ...data, ownerId });
    await log(ctx, ownerId, `${name} at ${property.name} saved`, "property");
    return id;
  },
});
