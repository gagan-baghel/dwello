import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { Field } from "../ui";
import { useData } from "../../lib/data";
import { money, today } from "../../lib/utils";
import { FormShell, text, cents } from "./FormShell";

export function PaymentForm({
  invoice,
  onClose,
}: {
  invoice: Doc<"invoices">;
  onClose: () => void;
}) {
  const save = useMutation(api.ledger.recordPayment);
  const { user, leases, tenants } = useData();
  const lease = leases.find((l) => l._id === invoice.leaseId);
  const tenant = tenants.find((t) => t._id === lease?.tenantId);
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <FormShell
      title="Record a payment"
      description={`${tenant?.name ?? "Tenant"} · ${money(invoice.amount - invoice.paid, user.currency)} outstanding`}
      onClose={onClose}
      submit="Record payment"
      onSave={(f) =>
        save({
          invoiceId: invoice._id,
          amount: cents(f, "amount"),
          date: text(f, "date"),
          method: text(f, "method") as
            "Bank transfer" | "Cash" | "Cheque" | "Other",
          reference: text(f, "reference"),
          requestId,
        })
      }
    >
      <p className="form-callout field-full">
        Record money you have already received. This does not charge the tenant.
      </p>
      <Field label="Amount received">
        <input
          name="amount"
          type="number"
          min="0.01"
          max={(invoice.amount - invoice.paid) / 100}
          step="0.01"
          defaultValue={(invoice.amount - invoice.paid) / 100}
          required
        />
      </Field>
      <Field label="Payment date">
        <input
          name="date"
          type="date"
          max={today()}
          defaultValue={today()}
          required
        />
      </Field>
      <Field label="Payment method" full>
        <select name="method">
          <option>Bank transfer</option>
          <option>Cash</option>
          <option>Cheque</option>
          <option>Other</option>
        </select>
      </Field>
      <Field label="Reference / note" full>
        <input
          name="reference"
          placeholder="Bank reference, cheque number, or note"
          maxLength={160}
        />
      </Field>
    </FormShell>
  );
}
