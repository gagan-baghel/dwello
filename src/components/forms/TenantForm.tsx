import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { Field } from "../ui";
import { FormShell, text } from "./FormShell";

export function TenantForm({
  tenant,
  onClose,
}: {
  tenant?: Doc<"tenants">;
  onClose: () => void;
}) {
  const save = useMutation(api.tenants.save);
  return (
    <FormShell
      title={tenant ? "Edit tenant" : "Welcome a new tenant"}
      description="A little context makes a better connection."
      onClose={onClose}
      submit="Save tenant"
      onSave={(f) =>
        save({
          id: tenant?._id,
          name: text(f, "name"),
          email: text(f, "email"),
          phone: text(f, "phone"),
          emergencyContact: text(f, "emergencyContact"),
          notes: text(f, "notes"),
        })
      }
    >
      <Field label="Full name" full>
        <input
          name="name"
          defaultValue={tenant?.name}
          placeholder="Olivia Rhye"
          required
          maxLength={160}
        />
      </Field>
      <Field label="Email address">
        <input
          name="email"
          type="email"
          defaultValue={tenant?.email}
          placeholder="olivia@example.com"
          required
          maxLength={254}
        />
      </Field>
      <Field label="Phone number">
        <input
          name="phone"
          type="tel"
          defaultValue={tenant?.phone}
          placeholder="+1 (415) 555-0100"
          maxLength={40}
        />
      </Field>
      <Field label="Emergency contact" full>
        <input
          name="emergencyContact"
          defaultValue={tenant?.emergencyContact}
          placeholder="Contact name and phone number"
          maxLength={200}
        />
      </Field>
      <Field label="Internal notes" full>
        <textarea
          name="notes"
          defaultValue={tenant?.notes}
          placeholder="Useful details for your team."
          maxLength={4000}
        />
      </Field>
    </FormShell>
  );
}
