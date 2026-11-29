import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import {
  CalendarPlus,
  CircleDollarSign,
  Download,
  Receipt,
  Wallet,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Badge, Modal, PageHeading, Stat } from "../components/ui";
import { Confirm, PaymentForm } from "../components/forms";
import {
  Details,
  RecordFilters,
  RecordsTable,
  useRecordSelection,
} from "../components/records";
import { useData } from "../lib/data";
import {
  currentMonth,
  errorText,
  exportCsv,
  invoiceStatus,
  money,
  monthLabel,
  prettyDate,
  today,
} from "../lib/utils";

export function Rent() {
  const { invoices, payments, leases, tenants, units, properties, user } =
    useData();
  const generate = useMutation(api.ledger.generate);
  const voidPayment = useMutation(api.ledger.voidPayment);
  const selection = useRecordSelection();
  const [search, setSearch] = useState("");
  const [generating, setGenerating] = useState(false);
  const [recordPayment, setRecordPayment] = useState(false);
  const [reverse, setReverse] = useState<Doc<"payments">>();
  const month =
    selection.params.get("month") ??
    (selection.params.get("status") === "Overdue" ? "All" : currentMonth());
  const filter = selection.params.get("status") ?? "All";
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const fmt = (amount: number) => money(amount, user.currency);
  const day = today();
  const rows = useMemo(() => {
    const leasesById = new Map(leases.map((lease) => [lease._id, lease]));
    const tenantsById = new Map(tenants.map((tenant) => [tenant._id, tenant]));
    const unitsById = new Map(units.map((unit) => [unit._id, unit]));
    const propertiesById = new Map(
      properties.map((property) => [property._id, property]),
    );
    return invoices
      .map((invoice) => {
        const lease = leasesById.get(invoice.leaseId);
        const tenant = lease && tenantsById.get(lease.tenantId);
        const unit = lease && unitsById.get(lease.unitId);
        return {
          invoice,
          tenant,
          unit,
          property: unit && propertiesById.get(unit.propertyId),
          status: invoiceStatus(invoice, day),
        };
      })
      .sort(
        (a, b) =>
          b.invoice.period.localeCompare(a.invoice.period) ||
          a.invoice.dueDate.localeCompare(b.invoice.dueDate) ||
          (a.tenant?.name ?? "").localeCompare(b.tenant?.name ?? ""),
      );
  }, [invoices, leases, tenants, units, properties, day]);
  const inPeriod = rows.filter(
    (row) => !validMonth || row.invoice.period === month,
  );
  const visible = inPeriod.filter(
    (row) =>
      (filter === "All" || row.status === filter) &&
      `${row.tenant?.name} ${row.property?.name} ${row.unit?.name}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const selected = rows.find((row) => row.invoice._id === selection.record);
  const paid = inPeriod.reduce((sum, row) => sum + row.invoice.paid, 0);
  const billed = inPeriod.reduce((sum, row) => sum + row.invoice.amount, 0);
  const overdue = inPeriod.reduce(
    (sum, row) =>
      sum +
      (row.status === "Overdue" ? row.invoice.amount - row.invoice.paid : 0),
    0,
  );
  const invoicePayments = payments
    .filter((item) => item.invoiceId === selected?.invoice._id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const close = () => {
    setRecordPayment(false);
    setReverse(undefined);
    selection.close();
  };
  return (
    <>
      <PageHeading
        eyebrow="FINANCES"
        title="Rent ledger"
        description="See what’s due and record payments as they arrive."
      >
        <button
          className="btn btn-secondary"
          disabled={!visible.length}
          onClick={() =>
            exportCsv(
              "dwello-rent-" + (validMonth ? month : "all") + ".csv",
              [
                "Month",
                "Tenant",
                "Property",
                "Unit",
                "Due",
                "Currency",
                "Invoiced",
                "Paid",
                "Balance",
                "Status",
              ],
              visible.map(({ invoice, tenant, property, unit, status }) => [
                invoice.period,
                tenant?.name ?? "",
                property?.name ?? "",
                unit?.name ?? "",
                invoice.dueDate,
                user.currency ?? "USD",
                (invoice.amount / 100).toFixed(2),
                (invoice.paid / 100).toFixed(2),
                ((invoice.amount - invoice.paid) / 100).toFixed(2),
                status,
              ]),
            )
          }
        >
          <Download size={16} />
          Export CSV
        </button>
        <button
          className="btn btn-primary"
          disabled={!validMonth || generating}
          title={!validMonth ? "Choose a month first" : undefined}
          onClick={async () => {
            setGenerating(true);
            try {
              const count = await generate({ period: month });
              toast.success(
                count
                  ? `${count} invoice${count === 1 ? "" : "s"} generated`
                  : "No new invoices for this month",
              );
            } catch (error) {
              toast.error(errorText(error));
            } finally {
              setGenerating(false);
            }
          }}
        >
          {generating ? (
            <Loader2 className="spin" size={16} />
          ) : (
            <CalendarPlus size={16} />
          )}
          Generate invoices
        </button>
      </PageHeading>
      <div className="stat-grid">
        <Stat
          label="Invoiced"
          value={fmt(billed)}
          detail={`${inPeriod.length} invoices`}
          icon={<Receipt size={19} />}
        />
        <Stat
          label="Collected"
          value={fmt(paid)}
          detail={validMonth ? monthLabel(month) : "All months"}
          icon={<CircleDollarSign size={19} />}
        />
        <Stat
          label="Outstanding"
          value={fmt(billed - paid)}
          detail="All unpaid balances in view"
          icon={<Wallet size={19} />}
        />
        <Stat
          label="Overdue"
          value={fmt(overdue)}
          detail="Past the due date"
          icon={<AlertCircle size={19} />}
        />
      </div>
      <RecordFilters
        search={search}
        setSearch={setSearch}
        placeholder="Search tenant or property…"
      >
        <input
          aria-label="Rent month"
          type="month"
          value={validMonth ? month : ""}
          onChange={(e) => selection.setParam("month", e.target.value || "All")}
        />
        <button
          className="btn btn-secondary"
          onClick={() =>
            selection.setParam("month", validMonth ? "All" : currentMonth())
          }
        >
          {validMonth ? "All months" : "This month"}
        </button>
        <select
          aria-label="Invoice status"
          value={filter}
          onChange={(e) => selection.setParam("status", e.target.value)}
        >
          {["All", "Paid", "Unpaid", "Partial", "Overdue"].map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </RecordFilters>
      <RecordsTable
        key={JSON.stringify([month, filter, search])}
        rows={visible}
        headers={[
          "Tenant / property",
          "Period",
          "Due date",
          "Invoiced",
          "Balance",
          "Status",
          "Actions",
        ]}
        empty="No matching invoices"
        description={
          validMonth
            ? "Generate invoices for the selected month, or update your filters."
            : "Choose a month to generate rent invoices from your leases."
        }
        renderRow={({ invoice, tenant, property, unit, status }) => (
          <tr key={invoice._id}>
            <td>
              <button
                className="cell-link"
                onClick={() => selection.select(invoice._id)}
              >
                {tenant?.name ?? "Tenant"}
              </button>
              <small>
                {property?.name} · {unit?.name}
              </small>
            </td>
            <td>{monthLabel(invoice.period)}</td>
            <td>{prettyDate(invoice.dueDate)}</td>
            <td>{fmt(invoice.amount)}</td>
            <td>
              <strong>{fmt(invoice.amount - invoice.paid)}</strong>
            </td>
            <td>
              <Badge>{status}</Badge>
            </td>
            <td>
              <button
                className="text-btn"
                onClick={() => selection.select(invoice._id)}
              >
                View invoice
              </button>
            </td>
          </tr>
        )}
      />
      {selected && !recordPayment && !reverse && (
        <Modal
          title={selected.tenant?.name ?? "Rent invoice"}
          description={`${monthLabel(selected.invoice.period)} · ${selected.property?.name}, ${selected.unit?.name}`}
          onClose={close}
        >
          <Details
            entries={[
              ["Status", <Badge>{selected.status}</Badge>],
              ["Due date", prettyDate(selected.invoice.dueDate)],
              ["Invoiced", fmt(selected.invoice.amount)],
              ["Received", fmt(selected.invoice.paid)],
              [
                "Outstanding",
                fmt(selected.invoice.amount - selected.invoice.paid),
              ],
            ]}
          />
          <h3 className="modal-subtitle">Payment history</h3>
          {invoicePayments.length ? (
            invoicePayments.map((payment) => (
              <div className="detail-line" key={payment._id}>
                <span>
                  <strong>
                    {fmt(payment.amount)} · {payment.method}
                  </strong>
                  <small>
                    {prettyDate(payment.date)}
                    {payment.reference ? " · " + payment.reference : ""}
                  </small>
                </span>
                {payment.voided ? (
                  <Badge>Reversed</Badge>
                ) : (
                  <button
                    className="text-btn"
                    onClick={() => setReverse(payment)}
                  >
                    Reverse
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="muted">No payments recorded yet.</p>
          )}
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={close}>
              Close
            </button>
            {selected.invoice.amount > selected.invoice.paid && (
              <button
                className="btn btn-primary"
                onClick={() => setRecordPayment(true)}
              >
                <Wallet size={16} />
                Record payment
              </button>
            )}
          </div>
        </Modal>
      )}
      {selected && recordPayment && (
        <PaymentForm
          invoice={selected.invoice}
          onClose={() => setRecordPayment(false)}
        />
      )}
      {reverse && (
        <Confirm
          title="Reverse this payment?"
          description={`${fmt(reverse.amount)} will be restored to the invoice balance. A reversed payment stays in the record for reference.`}
          action={() => voidPayment({ id: reverse._id })}
          label="Reverse payment"
          onClose={() => setReverse(undefined)}
        />
      )}
    </>
  );
}
