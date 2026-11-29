import { describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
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
  vi.stubEnv("CONVEX_CLOUD_URL", "https://dwello-test.convex.cloud");
  return backend;
}

async function manager(
  backend: ReturnType<typeof createBackend>,
  name: string,
) {
  const tokens = await backend.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { name });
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
    const demo = await manager(backend, "demo_test");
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
