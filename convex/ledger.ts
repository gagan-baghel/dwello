import { z } from "zod";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { requireWriteUser, owned, log } from "./lib/access";
import { reserveRecords } from "./lib/capacity";
import { appError } from "./lib/errors";
import { limitWorkspaceWrite } from "./lib/rateLimits";
import { rentForPeriod } from "./lib/rules";
import {
  amountField,
  dateField,
  input,
  monthField,
  textField,
} from "./lib/validation";

const paymentFields = z.object({
  amount: amountField(false),
  date: dateField,
  reference: textField("Payment reference", 160, { optional: true }),
  requestId: z
    .string()
    .min(16)
    .max(80)
    .regex(/^[a-zA-Z0-9-]+$/, { error: "Invalid payment request." }),
});

export const generate = mutation({
  args: { period: v.string() },
  handler: async (ctx, args) => {
    const ownerId = await requireWriteUser(ctx);
    const period = input(monthField, args.period);
    await limitWorkspaceWrite(ctx, ownerId, "invoiceRun");
    const leases = await ctx.db
      .query("leases")
      .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
      .collect();
    const pending: Omit<Doc<"invoices">, "_id" | "_creationTime">[] = [];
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
      if (!existing)
        pending.push({ ownerId, leaseId: lease._id, period, ...rent, paid: 0 });
    }
    await reserveRecords(ctx, ownerId, "invoices", pending.length);
    for (const invoice of pending) await ctx.db.insert("invoices", invoice);
    if (pending.length)
      await log(
        ctx,
        ownerId,
        `${pending.length} rent invoices generated for ${period}`,
        "invoice",
      );
    return pending.length;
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
    const ownerId = await requireWriteUser(ctx);
    const fields = input(paymentFields, args);
    if (fields.date > new Date().toISOString().slice(0, 10)) {
      throw appError("Payment date cannot be in the future.", "INVALID_INPUT");
    }

    const invoice = await owned(ctx, args.invoiceId, ownerId);
    const duplicate = await ctx.db
      .query("payments")
      .withIndex("by_request", (q) =>
        q.eq("ownerId", ownerId).eq("requestId", fields.requestId),
      )
      .unique();
    if (duplicate) {
      if (
        duplicate.invoiceId !== invoice._id ||
        duplicate.amount !== fields.amount ||
        duplicate.date !== fields.date ||
        duplicate.method !== args.method ||
        duplicate.reference !== fields.reference
      ) {
        throw appError(
          "This request already recorded a different payment. Reopen the payment form.",
        );
      }
      return duplicate._id;
    }
    if (fields.amount > invoice.amount - invoice.paid) {
      throw appError("Payment exceeds the outstanding balance.");
    }

    await reserveRecords(ctx, ownerId, "payments");
    const id = await ctx.db.insert("payments", {
      ...fields,
      invoiceId: invoice._id,
      method: args.method,
      ownerId,
      voided: false,
    });
    await ctx.db.patch(invoice._id, { paid: invoice.paid + fields.amount });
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
    const ownerId = await requireWriteUser(ctx);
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
