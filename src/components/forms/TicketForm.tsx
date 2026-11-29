import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Field } from "../ui";
import { useData } from "../../lib/data";
import { today } from "../../lib/utils";
import { FormShell, text, cents } from "./FormShell";

export function TicketForm({
  ticket,
  onClose,
  initialProperty,
}: {
  ticket?: Doc<"tickets">;
  onClose: () => void;
  initialProperty?: Id<"properties">;
}) {
  const save = useMutation(api.maintenance.save);
  const { properties, units } = useData();
  const [propertyId, setPropertyId] = useState(
    ticket?.propertyId ?? initialProperty ?? "",
  );
  return (
    <FormShell
      title={ticket ? "Maintenance details" : "Keep things running smoothly"}
      description="Track the issue, the next step, and who's taking care of it."
      onClose={onClose}
      submit="Save request"
      onSave={(f) =>
        save({
          id: ticket?._id,
          propertyId: propertyId as Id<"properties">,
          unitId: text(f, "unitId")
            ? (text(f, "unitId") as Id<"units">)
            : undefined,
          title: text(f, "title"),
          description: text(f, "description"),
          category: text(f, "category"),
          priority: text(f, "priority") as Doc<"tickets">["priority"],
          status: text(f, "status") as Doc<"tickets">["status"],
          assignee: text(f, "assignee"),
          dueDate: text(f, "dueDate"),
          cost: cents(f, "cost"),
        })
      }
    >
      <Field label="Issue title" full>
        <input
          name="title"
          defaultValue={ticket?.title}
          placeholder="e.g. Kitchen faucet leaking"
          required
          maxLength={160}
        />
      </Field>
      <Field label="Property">
        <select
          value={propertyId}
          onChange={(e) => setPropertyId(e.target.value as Id<"properties">)}
          required
        >
          <option value="">Select property</option>
          {properties
            .filter((p) => !p.archived || p._id === ticket?.propertyId)
            .map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Unit (optional)">
        <select
          key={propertyId}
          name="unitId"
          defaultValue={
            ticket?.propertyId === propertyId ? (ticket.unitId ?? "") : ""
          }
        >
          <option value="">Common area / whole property</option>
          {units
            .filter((u) => u.propertyId === propertyId)
            .map((u) => (
              <option key={u._id} value={u._id}>
                {u.name}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Category">
        <select name="category" defaultValue={ticket?.category ?? "General"}>
          {[
            "General",
            "Plumbing",
            "Electrical",
            "HVAC",
            "Appliances",
            "Cleaning",
            "Landscaping",
          ].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Priority">
        <select name="priority" defaultValue={ticket?.priority ?? "Medium"}>
          {["Low", "Medium", "High", "Urgent"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Status">
        <select name="status" defaultValue={ticket?.status ?? "Open"}>
          <option>Open</option>
          <option>In progress</option>
          <option>Resolved</option>
        </select>
      </Field>
      <Field label="Target date">
        <input
          name="dueDate"
          type="date"
          defaultValue={ticket?.dueDate || today()}
        />
      </Field>
      <Field label="Assigned to">
        <input
          name="assignee"
          defaultValue={ticket?.assignee}
          placeholder="Contractor name / company"
          maxLength={160}
        />
      </Field>
      <Field label="Estimated / actual cost">
        <input
          name="cost"
          type="number"
          min="0"
          step="0.01"
          defaultValue={(ticket?.cost ?? 0) / 100}
          required
        />
      </Field>
      <Field label="Description" full>
        <textarea
          name="description"
          defaultValue={ticket?.description}
          placeholder="What's happening? Include any access instructions."
          maxLength={4000}
        />
      </Field>
    </FormShell>
  );
}
