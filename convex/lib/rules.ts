export function periodBounds(period: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))
    throw new Error("Choose a valid month.");
  const monthStart = new Date(`${period}-01T00:00:00Z`);
  monthStart.setUTCMonth(monthStart.getUTCMonth() + 1, 0);
  const last = monthStart.getUTCDate();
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
