import { z } from "zod";
import { v, type Infer } from "convex/values";
import {
  internalMutation,
  mutation,
  type MutationCtx,
} from "./_generated/server";
import { requireUser, log } from "./lib/access";
import { rentForPeriod } from "./lib/rules";
import { appError } from "./lib/errors";
import { limitWorkspaceWrite } from "./lib/rateLimits";
import { input, textField } from "./lib/validation";
import { demoRole } from "./schema";
import type { Id } from "./_generated/dataModel";

const profileFields = z.object({
  name: textField("Name"),
  company: textField("Workspace name"),
});
const demoTenantName = "Orlando Diggs";
const brokerProfile = { name: "Maren Voss", company: "Alder Marlow Realty" };

export const initialize = mutation({
  args: {
    name: v.string(),
    company: v.string(),
    demo: v.boolean(),
    demoRole: v.optional(demoRole),
  },
  handler: async (ctx, args) => {
    const ownerId = await requireUser(ctx);
    const user = await ctx.db.get(ownerId);
    if (!user) throw appError("Please sign in to continue.", "UNAUTHENTICATED");
    if (user.initialized) return;
    const profile = input(profileFields, args);
    if (args.demoRole && !args.demo) {
      throw appError("Choose a demo role for a sample workspace.");
    }
    await limitWorkspaceWrite(ctx, ownerId);
    if (
      args.demo &&
      (await ctx.db
        .query("properties")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .first())
    ) {
      throw appError("Sample data can only be added to a new workspace.");
    }
    await ctx.db.patch(ownerId, {
      ...profile,
      ...(args.demoRole === "broker" ? brokerProfile : {}),
      ...(args.demoRole === "tenant" ? { name: demoTenantName } : {}),
      currency: "USD",
      initialized: true,
      isDemo: args.demo,
      demoRole: args.demoRole,
    });
    if (!args.demo) {
      await log(
        ctx,
        ownerId,
        "Your workspace is ready. Welcome to Dwello!",
        "property",
      );
      return;
    }
    await seedDemoWorkspace(ctx, ownerId, args.demoRole);
  },
});

export const createDemoUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("demo"),
      profile: v.object({ role: demoRole }),
    }),
  },
  returns: v.id("users"),
  handler: async (
    ctx,
    {
      method: {
        profile: { role },
      },
    },
  ) => {
    const ownerId = await ctx.db.insert("users", {
      name: role === "tenant" ? demoTenantName : "Alex Morgan",
      company: "Evergreen Properties",
      ...(role === "broker" ? brokerProfile : {}),
      currency: "USD",
      initialized: true,
      isDemo: true,
      demoRole: role,
    });
    await seedDemoWorkspace(ctx, ownerId, role);
    return ownerId;
  },
});

async function seedDemoWorkspace(
  ctx: MutationCtx,
  ownerId: Id<"users">,
  role: Infer<typeof demoRole> | undefined,
) {
  const now = new Date();
  const month = (offset: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1))
      .toISOString()
      .slice(0, 7);
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
  const specs = [
    {
      name: "The Willow Residences",
      address: "1248 Valencia Street",
      city: "San Francisco, CA",
      image: "/images/willow.jpg",
      rents: [2450, 2650, 2200, 2800],
    },
    {
      name: "Parkside Apartments",
      address: "380 Oak Avenue",
      city: "Oakland, CA",
      image: "/images/parkside.jpg",
      rents: [1950, 2150, 1850, 2300],
    },
    {
      name: "Cedar House",
      address: "72 Cedar Lane",
      city: "Berkeley, CA",
      image: "/images/cedar.jpg",
      rents: [3200, 3400],
    },
    {
      name: "The Westbrook",
      address: "915 Market Street",
      city: "San Francisco, CA",
      image: "/images/westbrook.jpg",
      rents: [2850, 2950],
    },
  ];
  const properties: Id<"properties">[] = [];
  const units: { id: Id<"units">; rent: number }[] = [];
  for (const [i, spec] of specs.entries()) {
    const id = await ctx.db.insert("properties", {
      ownerId,
      name: spec.name,
      address: spec.address,
      city: spec.city,
      type: i === 2 ? "House" : "Apartment",
      image: spec.image,
      notes:
        "Well-maintained residential property. Annual safety inspection scheduled.",
      archived: false,
    });
    properties.push(id);
    for (const [j, rent] of spec.rents.entries()) {
      const unitId = await ctx.db.insert("units", {
        ownerId,
        propertyId: id,
        name: `Unit ${j + 101}`,
        beds: (j % 2) + 1,
        baths: (j % 2) + 1,
        sqft: 680 + j * 180,
        rent: rent * 100,
        unavailable: false,
      });
      units.push({ id: unitId, rent: rent * 100 });
    }
  }
  const names = [
    "Olivia Rhye",
    "Phoenix Baker",
    "Lana Steiner",
    "Demi Wilkinson",
    "Drew Cano",
    "Natali Craig",
    demoTenantName,
    "Andi Lane",
    "Kate Morrison",
  ];
  const occupied = [0, 1, 2, 4, 5, 6, 8, 10, 11];
  for (const [i, name] of names.entries()) {
    const unit = units[occupied[i]];
    const tenantId = await ctx.db.insert("tenants", {
      ownerId,
      name,
      email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
      phone: `+1 (415) 555-01${String(i).padStart(2, "0")}`,
      emergencyContact: "Alex Morgan · +1 (415) 555-0199",
      notes: "Preferred contact: email. Sample tenant for your private demo.",
      archived: false,
    });
    if (role === "tenant" && name === demoTenantName) {
      await ctx.db.patch(ownerId, { demoTenantId: tenantId });
    }
    const lease = {
      ownerId,
      unitId: unit.id,
      tenantId,
      startDate: `${month(-8)}-01`,
      endDate: i < 2 ? day(15 + i * 10) : `${month(6)}-28`,
      rent: unit.rent,
      deposit: unit.rent,
      dueDay: 1,
      ended: false,
      notes:
        "12-month residential lease. Security deposit held separately from rent.",
    };
    const leaseId = await ctx.db.insert("leases", lease);
    for (let offset = -5; offset <= 0; offset++) {
      const period = month(offset);
      const charge = rentForPeriod(lease, period)!;
      const paid =
        offset < 0 || i < 6
          ? charge.amount
          : i === 6
            ? Math.round(charge.amount / 2)
            : 0;
      const invoiceId = await ctx.db.insert("invoices", {
        ownerId,
        leaseId,
        period,
        ...charge,
        paid,
      });
      if (paid)
        await ctx.db.insert("payments", {
          ownerId,
          invoiceId,
          amount: paid,
          date: `${period}-01`,
          method: "Bank transfer",
          reference: `DEMO-${i}-${period}`,
          requestId: `demo-payment-${i}-${period}`,
          voided: false,
        });
    }
  }
  const tasks = [
    {
      title: "Kitchen faucet leaking",
      description:
        "Tenant reports a persistent drip under the kitchen sink. Check the supply line and replace the seal if needed.",
      category: "Plumbing",
      priority: "High" as const,
      status: "Open" as const,
      p: 0,
      u: 0,
      assignee: "Mike · Bay Plumbing",
      due: 1,
      cost: 15000,
    },
    {
      title: "Annual HVAC service",
      description:
        "Seasonal filter replacement and heating system inspection for all units.",
      category: "HVAC",
      priority: "Medium" as const,
      status: "In progress" as const,
      p: 1,
      u: 4,
      assignee: "Sarah · Cool Air Co.",
      due: 3,
      cost: 28000,
    },
    {
      title: "Front entrance light out",
      description: "Replace the exterior light fixture and check the timer.",
      category: "Electrical",
      priority: "Medium" as const,
      status: "Open" as const,
      p: 2,
      u: 8,
      assignee: "",
      due: 2,
      cost: 8000,
    },
    {
      title: "Water heater not working",
      description:
        "No hot water reported this morning. Arrange an urgent inspection.",
      category: "Plumbing",
      priority: "Urgent" as const,
      status: "Open" as const,
      p: 3,
      u: 10,
      assignee: "Mike · Bay Plumbing",
      due: 0,
      cost: 0,
    },
    {
      title: "Bedroom window seal",
      description:
        "Draft around the window. Resealed and checked by contractor.",
      category: "General",
      priority: "Low" as const,
      status: "Resolved" as const,
      p: 0,
      u: 1,
      assignee: "James · Handyworks",
      due: -4,
      cost: 12000,
    },
  ];
  for (const [i, task] of tasks.entries()) {
    await ctx.db.insert("tickets", {
      ownerId,
      propertyId: properties[task.p],
      unitId: units[task.u].id,
      title: task.title,
      description: task.description,
      category: task.category,
      priority: task.priority,
      status: task.status,
      assignee: task.assignee,
      dueDate: day(task.due),
      cost: task.cost,
      createdAt: Date.now() - (i + 1) * 3600000,
      ...(task.status === "Resolved"
        ? { resolvedAt: Date.now() - 86400000 }
        : {}),
    });
  }
  for (const [i, item] of [
    ["Olivia Rhye's rent payment recorded", "payment"],
    ["Water heater not working · request opened", "maintenance"],
    ["Lease renewed for Kate Morrison", "lease"],
    ["Bedroom window seal · resolved", "maintenance"],
  ].entries())
    await ctx.db.insert("activity", {
      ownerId,
      text: item[0],
      type: item[1],
      createdAt: Date.now() - (i + 1) * 45 * 60000,
    });
}
