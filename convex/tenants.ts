import { z } from "zod";
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireWriteUser, owned, log } from "./lib/access";
import { appError } from "./lib/errors";
import { hasOccupancyOnOrAfter } from "./lib/rules";
import { reserveRecords } from "./lib/capacity";
import { emailField, input, notesField, textField } from "./lib/validation";

const tenantFields = z.object({
  name: textField("Name"),
  email: emailField,
  phone: textField("Phone number", 40, { optional: true }),
  emergencyContact: textField("Emergency contact", 200, { optional: true }),
  notes: notesField,
});

export const save = mutation({
  args: {
    id: v.optional(v.id("tenants")),
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    emergencyContact: v.string(),
    notes: v.string(),
  },
  handler: async (ctx, { id, ...args }) => {
    const ownerId = await requireWriteUser(ctx);
    if (id) await owned(ctx, id, ownerId);
    const data = input(tenantFields, args);
    const { email } = data;
    const tenants = await ctx.db
      .query("tenants")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .collect();
    if (tenants.some((t) => t._id !== id && !t.archived && t.email === email))
      throw appError("A tenant with that email already exists.");
    if (id) await ctx.db.patch(id, data);
    else {
      await reserveRecords(ctx, ownerId, "tenants");
      id = await ctx.db.insert("tenants", {
        ...data,
        ownerId,
        archived: false,
      });
    }
    await log(ctx, ownerId, `${data.name}'s tenant profile saved`, "tenant");
    return id;
  },
});

export const archive = mutation({
  args: { id: v.id("tenants"), archived: v.boolean() },
  handler: async (ctx, { id, archived }) => {
    const ownerId = await requireWriteUser(ctx);
    const tenant = await owned(ctx, id, ownerId);
    if (!archived) {
      const tenants = await ctx.db
        .query("tenants")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect();
      if (
        tenants.some(
          (other) =>
            other._id !== id && !other.archived && other.email === tenant.email,
        )
      ) {
        throw appError("An active tenant already uses this email address.");
      }
    }
    const leases = await ctx.db
      .query("leases")
      .withIndex("by_tenant", (q) => q.eq("tenantId", id))
      .collect();
    const today = new Date().toISOString().slice(0, 10);
    if (archived && leases.some((lease) => hasOccupancyOnOrAfter(lease, today)))
      throw appError(
        "The tenant is still occupying a unit or has an upcoming lease.",
      );
    await ctx.db.patch(id, { archived });
    await log(
      ctx,
      ownerId,
      `${tenant.name} ${archived ? "archived" : "restored"}`,
      "tenant",
    );
  },
});
