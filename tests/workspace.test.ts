import { afterEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { registerUsername } from "@convex-dev/auth/components/username/test";
import { register as registerRateLimiter } from "@convex-dev/rate-limiter/test";
import { writeBurst } from "../convex/lib/rateLimits";
import { workspaceLimits } from "../convex/lib/capacity";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
import { api, components } from "../convex/_generated/api";
import schema from "../convex/schema";
import { invoiceStatus, rentForPeriod } from "../convex/lib/rules";

const modules = import.meta.glob("../convex/**/*.ts");
const propertyInput = {
  name: "Elm Street",
  address: "100 Elm Street",
  city: "Oakland",
  type: "Apartment" as const,
  image: "/images/willow.jpg",
  notes: "",
};

function createBackend() {
  const backend = convexTest(schema, modules);
  registerCore(backend);
  registerUsername(backend);
  registerRateLimiter(backend);
  vi.stubEnv("CONVEX_CLOUD_URL", "https://dwello-test.convex.cloud");
  return backend;
}

async function manager(
  backend: ReturnType<typeof createBackend>,
  name: string,
  initialized = true,
) {
  const tokens = await backend.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { name, initialized });
    // Exercise Convex Auth's real session lookup without loading password hashing in Node.
    return ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
      userId,
      claims: { method: "usernamePassword", profile: {} },
      componentPath: "authPassword",
      accessTokenTtlSeconds: 300,
      refreshInactivityTimeoutSeconds: 3600,
      sessionMaxLifetimeSeconds: 86400,
    });
  });
  return backend.withIdentity(sessionIdentity(tokens));
}

async function portfolio(owner: Awaited<ReturnType<typeof manager>>) {
  const propertyId = await owner.mutation(api.properties.save, propertyInput);
  const unitId = await owner.mutation(api.properties.saveUnit, {
    propertyId,
    name: "Unit A",
    beds: 2,
    baths: 1,
    sqft: 820,
    rent: 125000,
    unavailable: false,
  });
  const tenantId = await owner.mutation(api.tenants.save, {
    name: "Test Tenant",
    email: "tenant@example.com",
    phone: "",
    emergencyContact: "",
    notes: "",
  });
  return { propertyId, unitId, tenantId };
}

describe("workspace boundaries", () => {
  it("lets a demo tenant report issues for only their own unit", async () => {
    const backend = createBackend();
    const tokens = await backend.mutation(api.auth.signInDemo, {
      role: "tenant",
    });
    const tenant = backend.withIdentity(sessionIdentity(tokens));
    const managerSession = await manager(backend, "manager_test");
    const issue = {
      title: "Bathroom fan stopped",
      description: "The switch works intermittently.",
    };

    await expect(
      backend.mutation(api.maintenance.reportIssue, issue),
    ).rejects.toThrow("Please sign in");
    await expect(
      managerSession.mutation(api.maintenance.reportIssue, issue),
    ).rejects.toThrow("requires a tenant demo");
    await expect(
      tenant.mutation(api.maintenance.reportIssue, { ...issue, title: " " }),
    ).rejects.toThrow("Title is required");
    const ticketId = await tenant.mutation(api.maintenance.reportIssue, issue);
    const overview = await tenant.query(api.workspace.roleOverview, {});
    expect(overview).toMatchObject({
      role: "tenant",
      tickets: expect.arrayContaining([
        { _id: ticketId, title: issue.title, status: "Open" },
      ]),
    });
    const ticket = await backend.run((ctx) => ctx.db.get(ticketId));
    expect(ticket).toMatchObject({ ...issue, ownerId: tokens.userId });
    const unit = await backend.run((ctx) => ctx.db.get(ticket!.unitId!));
    expect(unit).toMatchObject({ ownerId: tokens.userId, name: "Unit 101" });
    expect(
      (await managerSession.query(api.workspace.snapshot, {})).tickets,
    ).toEqual([]);
  });

  it("stores a private broker shortlist and accepts only available rentals", async () => {
    const backend = createBackend();
    const tokens = await backend.mutation(api.auth.signInDemo, {
      role: "broker",
    });
    const broker = backend.withIdentity(sessionIdentity(tokens));
    const otherTokens = await backend.mutation(api.auth.signInDemo, {
      role: "broker",
    });
    const otherBroker = backend.withIdentity(sessionIdentity(otherTokens));
    const overview = await broker.query(api.workspace.roleOverview, {});
    if (overview.role !== "broker") throw new Error("Expected broker overview");
    const unitId = overview.listings[0].id;
    const save = { unitId, saved: true };
    const unavailableUnit = await backend.run(async (ctx) => {
      const ownerId = ctx.db.normalizeId("users", tokens.userId);
      if (!ownerId) throw new Error("Expected broker account");
      const units = await ctx.db
        .query("units")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .collect();
      return units.find(
        (unit) => !overview.listings.some((listing) => listing.id === unit._id),
      );
    });
    if (!unavailableUnit) throw new Error("Expected seeded occupied unit");

    await expect(
      backend.mutation(api.workspace.setShortlistedRental, save),
    ).rejects.toThrow("Please sign in");
    await expect(
      otherBroker.mutation(api.workspace.setShortlistedRental, save),
    ).rejects.toThrow("rental is unavailable");
    await expect(
      broker.mutation(api.workspace.setShortlistedRental, {
        ...save,
        unitId: unavailableUnit._id,
      }),
    ).rejects.toThrow("rental is unavailable");
    await broker.mutation(api.workspace.setShortlistedRental, save);
    await broker.mutation(api.workspace.setShortlistedRental, save);
    expect(
      (await broker.query(api.users.current, {}))?.shortlistedUnitIds,
    ).toEqual([unitId]);
    expect(await broker.query(api.workspace.roleOverview, {})).toMatchObject({
      listings: expect.arrayContaining([
        { ...overview.listings[0], shortlisted: true },
      ]),
    });
    await broker.mutation(api.workspace.setShortlistedRental, {
      unitId,
      saved: false,
    });
    expect(
      (await broker.query(api.users.current, {}))?.shortlistedUnitIds,
    ).toEqual([]);
  });

  it("allows repeated demo role switching under its own bounded rate limit", async () => {
    vi.useFakeTimers();
    const backend = createBackend();
    const reviewer = backend.withRequestMetadata({ ip: "192.0.2.30" });
    const roles = ["tenant", "broker", "owner"] as const;
    for (let i = 0; i < 30; i++) {
      const role = roles[i % roles.length];
      const tokens = await reviewer.mutation(api.auth.signInDemo, { role });
      const session = backend.withIdentity(sessionIdentity(tokens));
      const user = await session.query(api.users.current, {});
      expect(user).toMatchObject({ demoRole: role, initialized: true });
      if (role === "owner") {
        expect(
          (await session.query(api.workspace.snapshot, {})).properties,
        ).toHaveLength(4);
      } else {
        expect((await session.query(api.workspace.roleOverview, {})).role).toBe(
          role,
        );
      }
      await reviewer.mutation(api.auth.signOut, {
        refreshToken: tokens.refreshToken,
      });
      expect(await session.query(api.auth.isAuthenticated, {})).toBe(false);
    }
    await expect(
      reviewer.mutation(api.auth.signInDemo, { role: "tenant" }),
    ).rejects.toThrow("Try again in 5 seconds");
    vi.advanceTimersByTime(5000);
    await expect(
      reviewer.mutation(api.auth.signInDemo, { role: "tenant" }),
    ).resolves.toHaveProperty("accessToken");
  });

  it("requires authentication and prevents reading or updating another manager's portfolio", async () => {
    const backend = createBackend();
    await expect(backend.query(api.workspace.snapshot, {})).rejects.toThrow(
      "Please sign in",
    );
    const alice = await manager(backend, "alice_test");
    const bob = await manager(backend, "bob_test");
    const { propertyId } = await portfolio(alice);
    expect(
      (await alice.query(api.workspace.snapshot, {})).properties,
    ).toHaveLength(1);
    expect(
      (await bob.query(api.workspace.snapshot, {})).properties,
    ).toHaveLength(0);
    await expect(
      bob.mutation(api.properties.save, { ...propertyInput, id: propertyId }),
    ).rejects.toThrow("Record not found");
  });

  it("initializes demo records once and keeps them private", async () => {
    const backend = createBackend();
    const demo = await manager(backend, "demo_test", false);
    const setup = {
      name: "Test Manager",
      company: "Test Workspace",
      demo: true,
    };
    await demo.mutation(api.seed.initialize, setup);
    await demo.mutation(api.seed.initialize, setup);
    const data = await demo.query(api.workspace.snapshot, {});
    expect(data.properties).toHaveLength(4);
    expect(data.units).toHaveLength(12);
    expect(data.invoices).toHaveLength(54);
    const other = await manager(backend, "other_test");
    expect(
      (await other.query(api.workspace.snapshot, {})).invoices,
    ).toHaveLength(0);
  });

  it("keeps tenant and broker demos scoped to their role and workspace", async () => {
    const backend = createBackend();
    const setup = { name: "Reviewer", company: "Demo portfolio", demo: true };
    const tenant = await manager(backend, "tenant_demo", false);
    const owner = await manager(backend, "owner_demo", false);
    const broker = await manager(backend, "broker_demo", false);

    await expect(
      tenant.mutation(api.seed.initialize, {
        ...setup,
        demo: false,
        demoRole: "tenant",
      }),
    ).rejects.toThrow("Choose a demo role");
    await tenant.mutation(api.seed.initialize, {
      ...setup,
      demoRole: "tenant",
    });
    await broker.mutation(api.seed.initialize, {
      ...setup,
      demoRole: "broker",
    });
    await owner.mutation(api.seed.initialize, { ...setup, demoRole: "owner" });

    const home = await tenant.query(api.workspace.roleOverview, {});
    expect(home.role).toBe("tenant");
    if (home.role !== "tenant") throw new Error("Expected tenant overview");
    expect(home.home.property).toBe("Cedar House");
    expect(home.invoices).toHaveLength(6);
    expect(home.invoices[0].amount - home.invoices[0].paid).toBeGreaterThan(0);
    expect(home.tickets.map((ticket) => ticket.title)).toEqual([
      "Front entrance light out",
    ]);

    const listings = await broker.query(api.workspace.roleOverview, {});
    expect(listings.role).toBe("broker");
    if (listings.role !== "broker") throw new Error("Expected broker overview");
    expect(listings.listings).toHaveLength(3);
    expect(
      listings.listings.map((listing) => listing.property.name),
    ).not.toContain("The Westbrook");

    await tenant.mutation(api.seed.initialize, { ...setup, demoRole: "owner" });
    expect((await tenant.query(api.users.current, {}))?.demoRole).toBe(
      "tenant",
    );
    for (const demo of [tenant, broker]) {
      await expect(demo.query(api.workspace.snapshot, {})).rejects.toThrow(
        "requires an owner workspace",
      );
      await expect(
        demo.mutation(api.properties.save, propertyInput),
      ).rejects.toThrow("requires an owner workspace");
    }
    await expect(owner.query(api.workspace.roleOverview, {})).rejects.toThrow(
      "requires a tenant or broker demo",
    );
    const ownerSnapshot = await owner.query(api.workspace.snapshot, {});
    expect(ownerSnapshot.invoices).toHaveLength(54);
    expect(ownerSnapshot.invoices.map((invoice) => invoice._id)).not.toContain(
      home.invoices[0]._id,
    );
    expect(ownerSnapshot.units.map((unit) => unit._id)).not.toContain(
      listings.listings[0].id,
    );
  });
});

describe("leases and ledger", () => {
  it("prevents overlapping leases, creates rent once, and preserves the balance on retries and reversals", async () => {
    const backend = createBackend();
    const owner = await manager(backend, "ledger_test");
    const { unitId, tenantId } = await portfolio(owner);
    const lease = {
      unitId,
      tenantId,
      startDate: "2024-02-10",
      endDate: "2024-04-30",
      rent: 125000,
      deposit: 125000,
      dueDay: 1,
      notes: "",
    };
    await owner.mutation(api.leases.create, lease);
    await expect(
      owner.mutation(api.leases.create, {
        ...lease,
        startDate: "2024-04-30",
        endDate: "2024-06-01",
      }),
    ).rejects.toThrow("already has a lease");
    const generated = await Promise.all([
      owner.mutation(api.ledger.generate, { period: "2024-02" }),
      owner.mutation(api.ledger.generate, { period: "2024-02" }),
    ]);
    expect(generated.reduce((total, value) => total + value, 0)).toBe(1);
    const [invoice] = (await owner.query(api.workspace.snapshot, {})).invoices;
    expect(invoice.amount).toBe(86207);
    expect(invoice.dueDate).toBe("2024-02-10");

    const payment = {
      invoiceId: invoice._id,
      date: "2024-02-10",
      method: "Bank transfer" as const,
      amount: 40000,
      reference: "Example transfer",
      requestId: "payment-test-0001",
    };
    const id = await owner.mutation(api.ledger.recordPayment, payment);
    expect(await owner.mutation(api.ledger.recordPayment, payment)).toBe(id);
    await expect(
      owner.mutation(api.ledger.recordPayment, {
        ...payment,
        amount: 50000,
        requestId: "payment-test-0002",
      }),
    ).rejects.toThrow("exceeds the outstanding balance");
    expect(
      (await owner.query(api.workspace.snapshot, {})).invoices[0].paid,
    ).toBe(40000);
    await owner.mutation(api.ledger.voidPayment, { id });
    await owner.mutation(api.ledger.voidPayment, { id });
    const final = await owner.query(api.workspace.snapshot, {});
    expect(final.invoices[0].paid).toBe(0);
    expect(final.payments).toHaveLength(1);
    expect(final.payments[0].voided).toBe(true);
  });

  it("retains historical rent, prorates the move-out month, and protects occupied dates", async () => {
    vi.useFakeTimers({ now: new Date("2025-06-20T12:00:00Z") });
    const backend = createBackend();
    const owner = await manager(backend, "early_end");
    const { unitId, tenantId } = await portfolio(owner);
    const term = {
      unitId,
      tenantId,
      startDate: "2025-04-01",
      endDate: "2025-11-30",
      rent: 90000,
      deposit: 0,
      dueDay: 1,
      notes: "",
    };
    const id = await owner.mutation(api.leases.create, term);
    expect(
      await owner.mutation(api.ledger.generate, { period: "2025-04" }),
    ).toBe(1);
    await expect(
      owner.mutation(api.leases.end, { id, endedOn: "2025-06-21" }),
    ).rejects.toThrow("no later than today");
    await owner.mutation(api.leases.end, { id, endedOn: "2025-06-15" });
    await expect(
      owner.mutation(api.leases.create, {
        ...term,
        startDate: "2025-06-15",
        endDate: "2025-06-30",
      }),
    ).rejects.toThrow("already has a lease");
    expect(
      await owner.mutation(api.ledger.generate, { period: "2025-05" }),
    ).toBe(1);
    expect(
      await owner.mutation(api.ledger.generate, { period: "2025-06" }),
    ).toBe(1);
    vi.advanceTimersByTime(6100);
    expect(
      await owner.mutation(api.ledger.generate, { period: "2025-07" }),
    ).toBe(0);
    await expect(
      owner.mutation(api.leases.create, {
        ...term,
        startDate: "2025-06-16",
        endDate: "2025-06-30",
      }),
    ).resolves.toBeDefined();

    const { leases, invoices } = await owner.query(api.workspace.snapshot, {});
    expect(leases.find((lease) => lease._id === id)).toMatchObject({
      ended: true,
      endDate: "2025-11-30",
      endedOn: "2025-06-15",
    });
    expect(invoices.map(({ period, amount }) => [period, amount])).toEqual([
      ["2025-04", 90000],
      ["2025-05", 90000],
      ["2025-06", 45000],
    ]);
  });

  it("cancels an upcoming lease without creating rent or blocking its dates", async () => {
    vi.useFakeTimers({ now: new Date("2025-06-20T12:00:00Z") });
    const backend = createBackend();
    const owner = await manager(backend, "cancel_lease");
    const { unitId, tenantId } = await portfolio(owner);
    const term = {
      unitId,
      tenantId,
      startDate: "2025-07-01",
      endDate: "2025-11-30",
      rent: 90000,
      deposit: 0,
      dueDay: 1,
      notes: "",
    };
    const id = await owner.mutation(api.leases.create, term);
    await expect(
      owner.mutation(api.leases.end, { id, endedOn: "2025-07-01" }),
    ).rejects.toThrow("without a move-out date");
    await owner.mutation(api.leases.end, { id });
    expect(
      await owner.mutation(api.ledger.generate, { period: "2025-07" }),
    ).toBe(0);
    await expect(
      owner.mutation(api.leases.create, term),
    ).resolves.toBeDefined();
  });

  it("handles leap months and distinguishes overdue partial rent from paid rent", () => {
    expect(
      rentForPeriod(
        {
          startDate: "2024-02-15",
          endDate: "2024-02-29",
          rent: 29000,
          dueDay: 1,
        },
        "2024-02",
      ),
    ).toEqual({ amount: 15000, dueDate: "2024-02-15" });
    expect(
      invoiceStatus(
        { amount: 1000, paid: 500, dueDate: "2024-02-15" },
        "2024-02-16",
      ),
    ).toBe("Overdue");
    expect(
      invoiceStatus(
        { amount: 1000, paid: 1000, dueDate: "2024-02-15" },
        "2024-02-16",
      ),
    ).toBe("Paid");
  });
});

describe("backend protections", () => {
  it("rejects oversized, malformed, and unsupported inputs without creating records", async () => {
    const backend = createBackend();
    const owner = await manager(backend, "validation_test");
    await expect(
      owner.mutation(api.properties.save, {
        ...propertyInput,
        notes: "x".repeat(4001),
      }),
    ).rejects.toThrow("Notes must be at most");
    await expect(
      owner.mutation(api.properties.save, {
        ...propertyInput,
        name: "Building\u0000A",
      }),
    ).rejects.toThrow("unsupported characters");
    await expect(
      owner.mutation(api.properties.save, {
        ...propertyInput,
        image: "/private/image.jpg",
      }),
    ).rejects.toThrow("Choose an available property image");
    await expect(
      owner.mutation(api.ledger.generate, { period: "2024-00" }),
    ).rejects.toThrow("Choose a valid month");
    const { unitId, tenantId } = await portfolio(owner);
    const lease = {
      unitId,
      tenantId,
      startDate: "2025-02-29",
      endDate: "2025-05-01",
      rent: 125000,
      deposit: 0,
      dueDay: 1,
      notes: "",
    };
    await expect(owner.mutation(api.leases.create, lease)).rejects.toThrow(
      "Enter a valid date",
    );
    await expect(
      owner.mutation(api.leases.create, {
        ...lease,
        startDate: "2025-02-28",
        rent: 1.5,
      }),
    ).rejects.toThrow("whole minor currency units");
    await expect(
      owner.mutation(api.leases.create, {
        ...lease,
        startDate: "2025-02-28",
        rent: Number.POSITIVE_INFINITY,
      }),
    ).rejects.toThrow("whole minor currency units");
    expect((await owner.query(api.workspace.snapshot, {})).leases).toEqual([]);
  });

  it("rejects cross-account links in a valid-looking lease or maintenance request", async () => {
    const backend = createBackend();
    const alice = await manager(backend, "isolated_alice");
    const bob = await manager(backend, "isolated_bob");
    const aliceRecords = await portfolio(alice);
    const bobRecords = await portfolio(bob);
    await expect(
      alice.mutation(api.leases.create, {
        unitId: aliceRecords.unitId,
        tenantId: bobRecords.tenantId,
        startDate: "2025-05-01",
        endDate: "2026-04-30",
        rent: 120000,
        deposit: 0,
        dueDay: 1,
        notes: "",
      }),
    ).rejects.toThrow("Record not found");
    await expect(
      alice.mutation(api.maintenance.save, {
        propertyId: aliceRecords.propertyId,
        unitId: bobRecords.unitId,
        title: "Fixture",
        description: "",
        category: "General",
        priority: "Low",
        status: "Open",
        assignee: "",
        dueDate: "",
        cost: 0,
      }),
    ).rejects.toThrow("Record not found");
  });

  it("throttles a workspace's write burst and allows other workspaces to keep working", async () => {
    vi.useFakeTimers();
    const backend = createBackend();
    const alice = await manager(backend, "write_burst");
    const bob = await manager(backend, "other_writer");
    const propertyId = await alice.mutation(api.properties.save, propertyInput);
    for (let i = 1; i < writeBurst; i++) {
      await alice.mutation(api.properties.save, {
        ...propertyInput,
        id: propertyId,
      });
    }
    await expect(
      alice.mutation(api.properties.save, { ...propertyInput, id: propertyId }),
    ).rejects.toThrow("Too many requests");
    await expect(
      bob.mutation(api.properties.save, propertyInput),
    ).resolves.toBeDefined();
    vi.advanceTimersByTime(1100);
    await expect(
      alice.mutation(api.properties.save, { ...propertyInput, id: propertyId }),
    ).resolves.toBe(propertyId);
  });

  it("throttles repeated invoice generation and enforces the workspace storage limit", async () => {
    vi.useFakeTimers();
    const backend = createBackend();
    const owner = await manager(backend, "capacity_test");
    for (let i = 0; i < 3; i++) {
      await expect(
        owner.mutation(api.ledger.generate, { period: "2025-01" }),
      ).resolves.toBe(0);
    }
    await expect(
      owner.mutation(api.ledger.generate, { period: "2025-01" }),
    ).rejects.toThrow("Too many requests");
    const user = await owner.query(api.users.current, {});
    if (!user) throw new Error("Missing test user");
    await backend.run(async (ctx) => {
      for (let i = 0; i < workspaceLimits.properties; i++) {
        await ctx.db.insert("properties", {
          ...propertyInput,
          ownerId: user._id,
          archived: false,
        });
      }
    });
    await expect(
      owner.mutation(api.properties.save, propertyInput),
    ).rejects.toThrow("This workspace supports up to");
    expect(
      (await owner.query(api.workspace.snapshot, {})).properties,
    ).toHaveLength(workspaceLimits.properties);
  });

  it("limits direct sign-in calls by request IP even when usernames do not exist", async () => {
    vi.useFakeTimers();
    const backend = createBackend();
    const fromOneAddress = backend.withRequestMetadata({ ip: "192.0.2.10" });
    const credentials = {
      username: "unregistered_user",
      password: "Ginkgo-Moth!8-SilverCloud",
    };
    for (let i = 0; i < 15; i++) {
      await expect(
        fromOneAddress.mutation(
          api.auth.signInWithUsernamePassword,
          credentials,
        ),
      ).resolves.toEqual({
        status: "error",
        userError: { error: "INVALID_CREDENTIALS" },
      });
    }
    await expect(
      fromOneAddress.mutation(api.auth.signInWithUsernamePassword, credentials),
    ).rejects.toThrow("Too many requests");
    await expect(
      backend
        .withRequestMetadata({ ip: "192.0.2.11" })
        .mutation(api.auth.signInWithUsernamePassword, credentials),
    ).resolves.toMatchObject({ status: "error" });
  });

  it("requires a stronger password on new accounts and supports closing public registration", async () => {
    const backend = createBackend();
    await expect(
      backend.mutation(api.auth.signUpWithUsernamePassword, {
        username: "new_user",
        password: "ABCDEFGHIJ",
      }),
    ).rejects.toThrow("at least 12 characters");

    vi.stubEnv("DWELLO_REGISTRATION", "closed");
    await expect(
      backend.mutation(api.auth.signInDemo, { role: "tenant" }),
    ).rejects.toThrow("Demo sign-in is currently disabled");
    await expect(
      backend.mutation(api.auth.signUpWithUsernamePassword, {
        username: "new_user",
        password: "Ginkgo-Moth!8-SilverCloud",
      }),
    ).rejects.toThrow("New accounts are currently disabled");
  });
});
