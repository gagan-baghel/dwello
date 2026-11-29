export function clean(value: string, label: string, max = 160) {
  const result = value.trim();
  if (!result || result.length > max)
    throw new Error(`${label} must contain 1–${max} characters.`);
  return result;
}
export function money(value: number, allowZero = true) {
  if (
    !Number.isSafeInteger(value) ||
    value < (allowZero ? 0 : 1) ||
    value > 1_000_000_000
  )
    throw new Error("Enter a valid amount (up to 10,000,000).");
  return value;
}
export function date(value: string) {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value
  )
    throw new Error("Enter a valid date.");
  return value;
}
export function periodBounds(period: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
    throw new Error("Choose a valid month.");
  const [year, month] = period.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { start: `${period}-01`, end: `${period}-${last}`, last };
}
export function overlaps(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
) {
  return aStart <= bEnd && bStart <= aEnd;
}
export function invoiceStatus(
  invoice: { amount: number; paid: number; dueDate: string },
  today: string,
) {
  if (invoice.paid >= invoice.amount) return "Paid";
  if (invoice.dueDate < today) return "Overdue";
  return invoice.paid > 0 ? "Partial" : "Unpaid";
}
export function rentForPeriod(
  lease: { startDate: string; endDate: string; rent: number; dueDay: number },
  period: string,
) {
  const { start, end, last } = periodBounds(period);
  if (!overlaps(start, end, lease.startDate, lease.endDate)) return null;
  const from = lease.startDate > start ? lease.startDate : start;
  const to = lease.endDate < end ? lease.endDate : end;
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const scheduled = `${period}-${String(Math.min(lease.dueDay, last)).padStart(2, "0")}`;
  return {
    amount: Math.round((lease.rent * days) / last),
    dueDate: scheduled < from ? from : scheduled,
  };
}
