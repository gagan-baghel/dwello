import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { priority, ticketStatus } from "./schema";
import { requireUser, owned, log } from "./lib/access";
import { clean, date, money } from "./lib/rules";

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
    const ownerId = await requireUser(ctx);
    const property = await owned(ctx, args.propertyId, ownerId);
    const existing = id ? await owned(ctx, id, ownerId) : null;
    if (
      property.archived &&
      !(existing?.propertyId === property._id && args.status === "Resolved")
    ) {
      throw new Error("Restore this property before opening maintenance.");
    }
    if (args.unitId) {
      const unit = await owned(ctx, args.unitId, ownerId);
      if (unit.propertyId !== args.propertyId)
        throw new Error("Choose a unit in this property.");
    }
    money(args.cost);
    if (args.dueDate) date(args.dueDate);
    const data = {
      ...args,
      title: clean(args.title, "Title"),
      description: args.description.trim().slice(0, 4000),
      category: clean(args.category, "Category", 50),
      assignee: args.assignee.trim().slice(0, 160),
      resolvedAt:
        args.status === "Resolved"
          ? (existing?.resolvedAt ?? Date.now())
          : undefined,
    };
    if (id) await ctx.db.patch(id, data);
    else
      id = await ctx.db.insert("tickets", {
        ...data,
        ownerId,
        createdAt: Date.now(),
      });
    await log(
      ctx,
      ownerId,
      `${data.title} · ${data.status.toLowerCase()}`,
      "maintenance",
    );
    return id;
  },
});
