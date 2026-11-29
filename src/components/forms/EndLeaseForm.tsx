import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { today } from "../../lib/utils";
import { Field } from "../ui";
import { FormShell, text } from "./FormShell";

export function EndLeaseForm({
  lease,
  onClose,
}: {
  lease: Doc<"leases">;
  onClose: () => void;
}) {
  const end = useMutation(api.leases.end);
  const day = today();
  const upcoming = lease.startDate > day;
  const latest = lease.endDate < day ? lease.endDate : day;
  return (
    <FormShell
      title={upcoming ? "Cancel upcoming lease?" : "End lease"}
      description={
        upcoming
          ? "This releases the unit for the planned dates. Existing invoices and payments stay in the ledger."
          : "Dwello can still invoice unbilled rent through the last occupied day. Existing invoices and payments stay as issued."
      }
      submit={upcoming ? "Cancel lease" : "End lease"}
      onClose={onClose}
      onSave={(form) =>
        end({
          id: lease._id,
          ...(upcoming ? {} : { endedOn: text(form, "endedOn") }),
        })
      }
    >
      {!upcoming && (
        <Field
          label="Last occupied day"
          hint="A new lease can start the following day."
          full
        >
          <input
            name="endedOn"
            type="date"
            min={lease.startDate}
            max={latest}
            defaultValue={latest}
            required
          />
        </Field>
      )}
    </FormShell>
  );
}
