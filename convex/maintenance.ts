import { z } from "zod";
import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { priority, ticketStatus } from "./schema";
import { requireWriteUser, owned, log } from "./lib/access";
import { appError } from "./lib/errors";
import { reserveRecords } from "./lib/capacity";
import { amountField, dateField, input, textField } from "./lib/validation";

const ticketFields = z.object({
  title: textField("Title"),
  description: textField("Description", 4000, {
    optional: true,
    multiline: true,
  }),
  category: z.enum(
    [
      "General",
      "Plumbing",
      "Electrical",
      "HVAC",
      "Appliances",
      "Cleaning",
      "Landscaping",
    ],
    { error: "Choose a maintenance category." },
  ),
  assignee: textField("Assignee", 160, { optional: true }),
  dueDate: z.union([dateField, z.literal("")], {
    error: "Enter a valid target date.",
  }),
  cost: amountField(),
});

export const save = mutation({
  args: {
    id: v.optional(v.id("tickets")),
    propertyId: v.id("properties"),
    unitId: v.optional(v.id("units")),
    title: v.string(),
    description: v.string(),
    category: v.string(),
    priority,
    status: ticketStatus,
    assignee: v.string(),
    dueDate: v.string(),
    cost: v.number(),
  },
  handler: async (ctx, { id, ...args }) => {
    const ownerId = await requireWriteUser(ctx);
    const fields = input(ticketFields, args);
    const property = await owned(ctx, args.propertyId, ownerId);
    const existing = id ? await owned(ctx, id, ownerId) : null;
    if (
      property.archived &&
      !(existing?.propertyId === property._id && args.status === "Resolved")
    ) {
      throw appError("Restore this property before opening maintenance.");
    }
    if (args.unitId) {
      const unit = await owned(ctx, args.unitId, ownerId);
      if (unit.propertyId !== args.propertyId)
        throw appError("Choose a unit in this property.");
    }
    const data = {
      ...fields,
      propertyId: args.propertyId,
      unitId: args.unitId,
      status: args.status,
      priority: args.priority,
      resolvedAt:
        args.status === "Resolved"
          ? (existing?.resolvedAt ?? Date.now())
          : undefined,
    };
    if (id) await ctx.db.patch(id, data);
    else {
      await reserveRecords(ctx, ownerId, "tickets");
      id = await ctx.db.insert("tickets", {
        ...data,
        ownerId,
        createdAt: Date.now(),
      });
    }
    await log(
      ctx,
      ownerId,
      `${data.title} · ${data.status.toLowerCase()}`,
      "maintenance",
    );
    return id;
  },
});
