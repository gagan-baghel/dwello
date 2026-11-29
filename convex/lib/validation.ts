import { z } from "zod";
import { appError } from "./errors";

export function input<T extends z.ZodType>(
  schema: T,
  value: unknown,
): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw appError(
      result.error.issues[0]?.message ?? "Check the submitted values.",
      "INVALID_INPUT",
    );
  }
  return result.data;
}

export function textField(
  label: string,
  max = 160,
  options?: { optional?: boolean; multiline?: boolean },
) {
  // Keep line breaks and tabs in notes, but reject other control characters.
  const controls = options?.multiline
    ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/
    : /[\u0000-\u001F\u007F-\u009F]/;

  return z
    .string()
    .max(max, { error: `${label} must be at most ${max} characters.` })
    .refine((value) => !controls.test(value), {
      error: `${label} contains unsupported characters.`,
    })
    .trim()
    .min(options?.optional ? 0 : 1, { error: `${label} is required.` });
}

export const notesField = textField("Notes", 4000, {
  optional: true,
  multiline: true,
});

export const emailField = textField("Email address", 254)
  .toLowerCase()
  .pipe(z.email({ error: "Enter a valid email address." }));

export const optionalEmailField = z.union(
  [
    emailField,
    textField("Email address", 254, { optional: true }).pipe(z.literal("")),
  ],
  {
    error: "Enter a valid email address.",
  },
);

export const dateField = z.iso.date({ error: "Enter a valid date." });

export const monthField = z
  .string()
  .length(7, { error: "Choose a valid month." })
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: "Choose a valid month." });

export function amountField(allowZero = true) {
  return z
    .int({ error: "Enter an amount in whole minor currency units." })
    .min(allowZero ? 0 : 1, {
      error: allowZero
        ? "Amount cannot be negative."
        : "Amount must be greater than zero.",
    })
    .max(1_000_000_000, { error: "Amount cannot exceed 10,000,000." });
}

export const dueDayField = z
  .int()
  .min(1)
  .max(28, { error: "Rent due day must be between 1 and 28." });
export const propertyImage = z.enum(
  [
    "/images/willow.jpg",
    "/images/parkside.jpg",
    "/images/cedar.jpg",
    "/images/westbrook.jpg",
  ],
  { error: "Choose an available property image." },
);
