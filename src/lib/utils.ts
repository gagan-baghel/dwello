import type { Doc } from "../../convex/_generated/dataModel";
import { ConvexError } from "convex/values";
export { invoiceStatus } from "../../convex/lib/rules";
import { occupiesUnitOn } from "../../convex/lib/rules";

export const today = () => new Date().toISOString().slice(0, 10);
export function oneYearTermEnd(from: string) {
  const date = new Date(from + "T12:00:00Z");
  date.setUTCFullYear(date.getUTCFullYear() + 1);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
export function nextDay(from: string) {
  return new Date(Date.parse(from) + 86400000).toISOString().slice(0, 10);
}
export const currentMonth = () => today().slice(0, 7);
export const money = (cents: number, currency = "USD", compact = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
    ...(compact ? { notation: "compact" as const } : {}),
  }).format(cents / 100);
export const prettyDate = (date: string) =>
  date
    ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Not set";
export const monthLabel = (month: string) =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
export const leaseStatus = (lease: Doc<"leases">) =>
  lease.ended
    ? "Ended"
    : lease.endDate < today()
      ? "Expired"
      : lease.startDate > today()
        ? "Upcoming"
        : "Active";
export const occupiedToday = (lease: Doc<"leases">) =>
  occupiesUnitOn(lease, today());
export const errorText = (error: unknown) => {
  if (
    error instanceof ConvexError &&
    error.data &&
    typeof error.data === "object" &&
    "message" in error.data &&
    typeof error.data.message === "string"
  ) {
    return error.data.message;
  }
  return "Something went wrong. Please try again.";
};

export function csvCell(value: string | number) {
  let cell = String(value);
  if (/^[\t\r\n]|^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(cell)) cell = `'${cell}`;
  return `"${cell.replaceAll('"', '""')}"`;
}

export function exportCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
) {
  const blob = new Blob(
    [
      "\ufeff" +
        [headers, ...rows]
          .map((row) => row.map(csvCell).join(","))
          .join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8;" },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
