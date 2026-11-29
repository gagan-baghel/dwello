import { useState } from "react";
import { useMutation } from "convex/react";
import { Check } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { Field } from "../ui";
import { FormShell, text, number, cents } from "./FormShell";

const propertyImages = ["willow", "parkside", "cedar", "westbrook"];
export function PropertyForm({
  property,
  onClose,
  onSaved,
}: {
  property?: Doc<"properties">;
  onClose: () => void;
  onSaved?: (id: Id<"properties">) => void;
}) {
  const save = useMutation(api.properties.save);
  const [image, setImage] = useState(property?.image ?? "/images/willow.jpg");
  return (
    <FormShell
      title={property ? "Edit property" : "A new place in your portfolio"}
      description="Start with the building. Add individual units next."
      submit={property ? "Save property" : "Add property"}
      onClose={onClose}
      onSave={async (f) => {
        const id = await save({
          id: property?._id,
          name: text(f, "name"),
          address: text(f, "address"),
          city: text(f, "city"),
          type: text(f, "type") as Doc<"properties">["type"],
          image,
          notes: text(f, "notes"),
        });
        onSaved?.(id);
      }}
    >
      <Field label="Property name" full>
        <input
          name="name"
          placeholder="e.g. The Willow Residences"
          defaultValue={property?.name}
          required
          maxLength={160}
        />
      </Field>
      <Field label="Street address" full>
        <input
          name="address"
          placeholder="1248 Valencia Street"
          defaultValue={property?.address}
          required
          maxLength={160}
        />
      </Field>
      <Field label="City / region">
        <input
          name="city"
          placeholder="San Francisco, CA"
          defaultValue={property?.city}
          required
        />
      </Field>
      <Field label="Property type">
        <select name="type" defaultValue={property?.type ?? "Apartment"}>
          <option>Apartment</option>
          <option>House</option>
          <option>Commercial</option>
        </select>
      </Field>
      <div className="field field-full">
        <span>Cover photo</span>
        <div className="image-picker">
          {propertyImages.map((p) => (
            <button
              key={p}
              type="button"
              className={image.includes(p) ? "selected" : ""}
              aria-label={`Choose ${p} cover`}
              aria-pressed={image.includes(p)}
              onClick={() => setImage(`/images/${p}.jpg`)}
            >
              <img src={`/images/${p}.jpg`} alt={`${p} property exterior`} />
              {image.includes(p) && <Check size={16} />}
            </button>
          ))}
        </div>
      </div>
      <Field label="Notes" full>
        <textarea
          name="notes"
          defaultValue={property?.notes}
          placeholder="Access details, building information, or anything worth keeping."
          maxLength={4000}
        />
      </Field>
    </FormShell>
  );
}
export function UnitForm({
  propertyId,
  unit,
  onClose,
}: {
  propertyId: Id<"properties">;
  unit?: Doc<"units">;
  onClose: () => void;
}) {
  const save = useMutation(api.properties.saveUnit);
  return (
    <FormShell
      title={unit ? "Edit unit" : "Add a unit"}
      description="Keep each rentable space organized."
      onClose={onClose}
      submit="Save unit"
      onSave={(f) =>
        save({
          id: unit?._id,
          propertyId,
          name: text(f, "name"),
          beds: number(f, "beds"),
          baths: number(f, "baths"),
          sqft: number(f, "sqft"),
          rent: cents(f, "rent"),
          unavailable: f.get("unavailable") === "on",
        })
      }
    >
      <Field label="Unit name" full>
        <input
          name="name"
          defaultValue={unit?.name}
          placeholder="Unit 101"
          required
          maxLength={50}
        />
      </Field>
      <Field label="Bedrooms">
        <input
          name="beds"
          type="number"
          min="0"
          max="100"
          defaultValue={unit?.beds ?? 1}
          required
        />
      </Field>
      <Field label="Bathrooms">
        <input
          name="baths"
          type="number"
          min="0"
          max="100"
          step="0.5"
          defaultValue={unit?.baths ?? 1}
          required
        />
      </Field>
      <Field label="Floor area (sq ft)">
        <input
          name="sqft"
          type="number"
          min="0"
          max="1000000"
          defaultValue={unit?.sqft ?? 700}
          required
        />
      </Field>
      <Field label="Market rent / month">
        <input
          name="rent"
          type="number"
          min="0"
          max="10000000"
          step="0.01"
          defaultValue={(unit?.rent ?? 0) / 100}
          required
        />
      </Field>
      <label className="checkbox field-full">
        <input
          name="unavailable"
          type="checkbox"
          defaultChecked={unit?.unavailable}
        />
        Unavailable for new leases (renovation or owner use)
      </label>
    </FormShell>
  );
}
