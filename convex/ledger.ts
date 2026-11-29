import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser, owned, log } from "./lib/access";
import { date, money, periodBounds, rentForPeriod } from "./lib/rules";

export const generate = mutation({
  args: { period: v.string() },
  handler: async (ctx, { period }) => {
    const ownerId = await requireUser(ctx);
    periodBounds(period);
    const leases = await ctx.db
      .query("leases")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .collect();
    let count = 0;
    for (const lease of leases) {
      if (lease.ended) continue;
      const rent = rentForPeriod(lease, period);
      if (!rent) continue;
      const existing = await ctx.db
        .query("invoices")
        .withIndex("by_lease_period", (q) =>
          q.eq("leaseId", lease._id).eq("period", period),
        )
        .unique();
      if (!existing) {
        await ctx.db.insert("invoices", {
          ownerId,
          leaseId: lease._id,
          period,
          ...rent,
          paid: 0,
        });
        count++;
      }
    }
    if (count)
      await log(
        ctx,
        ownerId,
        `${count} rent invoices generated for ${period}`,
        "invoice",
      );
    return count;
  },
});

export const recordPayment = mutation({
  args: {
    invoiceId: v.id("invoices"),
    amount: v.number(),
    date: v.string(),
    method: v.union(
      v.literal("Bank transfer"),
      v.literal("Cash"),
      v.literal("Cheque"),
      v.literal("Other"),
    ),
    reference: v.string(),
    requestId: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireUser(ctx);
    const invoice = await owned(ctx, args.invoiceId, ownerId);
    money(args.amount, false);
    date(args.date);
    if (args.date > new Date().toISOString().slice(0, 10))
      throw new Error("Payment date cannot be in the future.");
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(args.requestId))
      throw new Error("Invalid payment request.");
    const duplicate = await ctx.db
      .query("payments")
      .withIndex("by_request", (q) =>
        q.eq("ownerId", ownerId).eq("requestId", args.requestId),
      )
      .unique();
    const reference = args.reference.trim().slice(0, 160);
    if (duplicate) {
      if (
        duplicate.invoiceId !== args.invoiceId ||
        duplicate.amount !== args.amount ||
        duplicate.date !== args.date ||
        duplicate.method !== args.method ||
        duplicate.reference !== reference
      ) {
        throw new Error(
          "This request already recorded a different payment. Reopen the payment form.",
        );
      }
      return duplicate._id;
    }
    if (args.amount > invoice.amount - invoice.paid)
      throw new Error("Payment exceeds the outstanding balance.");
    const id = await ctx.db.insert("payments", {
      ...args,
      reference,
      ownerId,
      voided: false,
    });
    await ctx.db.patch(invoice._id, { paid: invoice.paid + args.amount });
    await log(
      ctx,
      ownerId,
      `Payment recorded against ${invoice.period} rent`,
      "payment",
    );
    return id;
  },
});

export const voidPayment = mutation({
  args: { id: v.id("payments") },
  handler: async (ctx, { id }) => {
    const ownerId = await requireUser(ctx);
    const payment = await owned(ctx, id, ownerId);
    if (payment.voided) return;
    const invoice = await owned(ctx, payment.invoiceId, ownerId);
    await ctx.db.patch(id, { voided: true });
    await ctx.db.patch(invoice._id, { paid: invoice.paid - payment.amount });
    await log(
      ctx,
      ownerId,
      `Payment reversed for ${invoice.period}. Balance restored.`,
      "payment",
    );
  },
});
