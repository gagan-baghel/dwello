import { query } from "./_generated/server";
import { requireManager, requireUser } from "./lib/access";
import { workspaceLimits } from "./lib/capacity";
import { appError } from "./lib/errors";
import { hasOccupancyOnOrAfter } from "./lib/rules";

export const snapshot = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireUser(ctx);
    requireManager(await ctx.db.get(ownerId));
    // shortcut: cap the reactive snapshot; switch to per-screen pagination for larger portfolios.
    const [
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
      activity,
    ] = await Promise.all([
      ctx.db
        .query("properties")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.properties + 1),
      ctx.db
        .query("units")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.units + 1),
      ctx.db
        .query("tenants")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.tenants + 1),
      ctx.db
        .query("leases")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.leases + 1),
      ctx.db
        .query("invoices")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.invoices + 1),
      ctx.db
        .query("payments")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.payments + 1),
      ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(workspaceLimits.tickets + 1),
      ctx.db
        .query("activity")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .order("desc")
        .take(30),
    ]);
    const records = {
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
    };
    for (const table of Object.keys(records) as (keyof typeof records)[]) {
      if (records[table].length > workspaceLimits[table]) {
        throw appError(
          "Your workspace exceeds the supported record capacity.",
          "WORKSPACE_LIMIT",
        );
      }
    }
    return {
      properties,
      units,
      tenants,
      leases,
      invoices,
      payments,
      tickets,
      activity,
    };
  },
});

export const roleOverview = query({
  args: {},
  handler: async (ctx) => {
    const ownerId = await requireUser(ctx);
    const user = await ctx.db.get(ownerId);
    if (user?.demoRole === "broker") {
      const [properties, units, leases] = await Promise.all([
        ctx.db
          .query("properties")
          .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
          .collect(),
        ctx.db
          .query("units")
          .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
          .collect(),
        ctx.db
          .query("leases")
          .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
          .collect(),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const reserved = new Set(
        leases
          .filter((lease) => hasOccupancyOnOrAfter(lease, today))
          .map((lease) => lease.unitId),
      );
      const activeProperties = new Map(
        properties
          .filter((property) => !property.archived)
          .map((p) => [p._id, p]),
      );
      const listings = units.flatMap((unit) => {
        const property = activeProperties.get(unit.propertyId);
        if (!property || unit.unavailable || reserved.has(unit._id)) return [];
        const { name, address, city, image } = property;
        return [
          {
            id: unit._id,
            unit: unit.name,
            beds: unit.beds,
            baths: unit.baths,
            sqft: unit.sqft,
            rent: unit.rent,
            property: { name, address, city, image },
          },
        ];
      });
      return { role: "broker" as const, listings };
    }

    if (user?.demoRole !== "tenant" || !user.demoTenantId) {
      throw appError(
        "This view requires a tenant or broker demo.",
        "FORBIDDEN",
      );
    }
    const tenantId = user.demoTenantId;
    const lease = await ctx.db
      .query("leases")
      .withIndex("by_tenant", (q) => q.eq("tenantId", tenantId))
      .filter((q) => q.eq(q.field("ownerId"), ownerId))
      .first();
    if (!lease) throw appError("No sample lease found.", "NOT_FOUND");
    const [unit, invoices, tickets] = await Promise.all([
      ctx.db.get(lease.unitId),
      ctx.db
        .query("invoices")
        .withIndex("by_lease_period", (q) => q.eq("leaseId", lease._id))
        .filter((q) => q.eq(q.field("ownerId"), ownerId))
        .order("desc")
        .take(6),
      ctx.db
        .query("tickets")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .filter((q) => q.eq(q.field("unitId"), lease.unitId))
        .collect(),
    ]);
    const property =
      unit?.ownerId === ownerId && (await ctx.db.get(unit.propertyId));
    if (!unit || !property || property.ownerId !== ownerId) {
      throw appError("No sample home found.", "NOT_FOUND");
    }
    return {
      role: "tenant" as const,
      home: {
        property: property.name,
        address: property.address,
        city: property.city,
        unit: unit.name,
        startDate: lease.startDate,
        endDate: lease.endDate,
        rent: lease.rent,
      },
      invoices: invoices.map(({ _id, period, dueDate, amount, paid }) => ({
        _id,
        period,
        dueDate,
        amount,
        paid,
      })),
      tickets: tickets.map(({ _id, title, status }) => ({
        _id,
        title,
        status,
      })),
    };
  },
});
