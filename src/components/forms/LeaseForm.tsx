import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Field } from "../ui";
import { useData } from "../../lib/data";
import { nextDay, oneYearTermEnd, today } from "../../lib/utils";
import { FormShell, text, number, cents } from "./FormShell";

export function LeaseForm({
  onClose,
  initialUnit,
  initialTenant,
  renewal,
}: {
  onClose: () => void;
  initialUnit?: Id<"units">;
  initialTenant?: Id<"tenants">;
  renewal?: Doc<"leases">;
}) {
  const { units, properties, tenants } = useData();
  const [unitId, setUnitId] = useState(renewal?.unitId ?? initialUnit ?? "");
  const unit = units.find((u) => u._id === unitId);
  const startDate = renewal ? nextDay(renewal.endDate) : today();
  const create = useMutation(api.leases.create);
  return (
    <FormShell
      title={renewal ? "Renew lease" : "Create lease"}
      description={
        renewal
          ? "Add a new lease term and preserve the previous lease and its invoices."
          : "Set the rental terms for a tenant and unit."
      }
      onClose={onClose}
      submit={renewal ? "Save renewal" : "Create lease"}
      onSave={(f) =>
        create({
          unitId: unitId as Id<"units">,
          tenantId: text(f, "tenantId") as Id<"tenants">,
          startDate: text(f, "startDate"),
          endDate: text(f, "endDate"),
          rent: cents(f, "rent"),
          deposit: cents(f, "deposit"),
          dueDay: number(f, "dueDay"),
          notes: text(f, "notes"),
        })
      }
    >
      <Field label="Property & unit" full>
        <select
          value={unitId}
          disabled={Boolean(renewal)}
          onChange={(e) => setUnitId(e.target.value as Id<"units">)}
          required
        >
          <option value="">Select a unit</option>
          {units
            .filter(
              (u) =>
                !u.unavailable &&
                !properties.find((p) => p._id === u.propertyId)?.archived,
            )
            .map((u) => (
              <option key={u._id} value={u._id}>
                {properties.find((p) => p._id === u.propertyId)?.name} ·{" "}
                {u.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Tenant" full>
        <select
          name="tenantId"
          defaultValue={renewal?.tenantId ?? initialTenant ?? ""}
          required
        >
          <option value="">Select a tenant</option>
          {tenants
            .filter((t) => !t.archived)
            .map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Start date">
        <input name="startDate" type="date" defaultValue={startDate} required />
      </Field>
      <Field label="End date">
        <input
          name="endDate"
          type="date"
          defaultValue={oneYearTermEnd(startDate)}
          required
        />
      </Field>
      <Field label="Monthly rent">
        <input
          key={`rent-${unitId}`}
          name="rent"
          type="number"
          min="0.01"
          step="0.01"
          defaultValue={(renewal?.rent ?? unit?.rent ?? 0) / 100}
          required
        />
      </Field>
      <Field label="Security deposit">
        <input
          key={`deposit-${unitId}`}
          name="deposit"
          type="number"
          min="0"
          step="0.01"
          defaultValue={(renewal?.deposit ?? unit?.rent ?? 0) / 100}
          required
        />
      </Field>
      <Field label="Rent due day" hint="1–28. Partial months are prorated.">
        <input
          name="dueDay"
          type="number"
          min="1"
          max="28"
          defaultValue={renewal?.dueDay ?? 1}
          required
        />
      </Field>
      <Field label="Notes" full>
        <textarea
          name="notes"
          defaultValue={renewal?.notes}
          placeholder="Additional lease terms or notes."
          maxLength={4000}
        />
      </Field>
    </FormShell>
  );
}
