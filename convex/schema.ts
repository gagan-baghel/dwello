import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const propertyType = v.union(
  v.literal("Apartment"),
  v.literal("House"),
  v.literal("Commercial"),
);
export const priority = v.union(
  v.literal("Low"),
  v.literal("Medium"),
  v.literal("High"),
  v.literal("Urgent"),
);
export const ticketStatus = v.union(
  v.literal("Open"),
  v.literal("In progress"),
  v.literal("Resolved"),
);
export const demoRole = v.union(
  v.literal("tenant"),
  v.literal("owner"),
  v.literal("broker"),
);
export default defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    company: v.optional(v.string()),
    email: v.optional(v.string()),
    currency: v.optional(v.string()),
    initialized: v.optional(v.boolean()),
    isDemo: v.optional(v.boolean()),
    demoRole: v.optional(demoRole),
    demoTenantId: v.optional(v.id("tenants")),
    shortlistedUnitIds: v.optional(v.array(v.id("units"))),
  }),
  properties: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    address: v.string(),
    city: v.string(),
    type: propertyType,
    image: v.string(),
    notes: v.string(),
    archived: v.boolean(),
  }).index("by_owner", ["ownerId"]),
  units: defineTable({
    ownerId: v.id("users"),
    propertyId: v.id("properties"),
    name: v.string(),
    beds: v.number(),
    baths: v.number(),
    sqft: v.number(),
    rent: v.number(),
    unavailable: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_property", ["propertyId"]),
  tenants: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    email: v.string(),
    phone: v.string(),
    emergencyContact: v.string(),
    notes: v.string(),
    archived: v.boolean(),
  }).index("by_owner", ["ownerId"]),
  leases: defineTable({
    ownerId: v.id("users"),
    unitId: v.id("units"),
    tenantId: v.id("tenants"),
    startDate: v.string(),
    endDate: v.string(),
    rent: v.number(),
    deposit: v.number(),
    dueDay: v.number(),
    ended: v.boolean(),
    endedOn: v.optional(v.string()),
    notes: v.string(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_unit", ["unitId"])
    .index("by_tenant", ["tenantId"]),
  invoices: defineTable({
    ownerId: v.id("users"),
    leaseId: v.id("leases"),
    period: v.string(),
    dueDate: v.string(),
    amount: v.number(),
    paid: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_lease_period", ["leaseId", "period"]),
  payments: defineTable({
    ownerId: v.id("users"),
    invoiceId: v.id("invoices"),
    amount: v.number(),
    date: v.string(),
    method: v.string(),
    reference: v.string(),
    requestId: v.string(),
    voided: v.boolean(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_request", ["ownerId", "requestId"])
    .index("by_invoice", ["invoiceId"]),
  tickets: defineTable({
    ownerId: v.id("users"),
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
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  }).index("by_owner", ["ownerId"]),
  activity: defineTable({
    ownerId: v.id("users"),
    text: v.string(),
    type: v.string(),
    createdAt: v.number(),
  }).index("by_owner", ["ownerId"]),
  workspaceUsage: defineTable({
    ownerId: v.id("users"),
    table: v.union(
      v.literal("properties"),
      v.literal("units"),
      v.literal("tenants"),
      v.literal("leases"),
      v.literal("invoices"),
      v.literal("payments"),
      v.literal("tickets"),
    ),
    count: v.number(),
  }).index("by_owner_table", ["ownerId", "table"]),
});
