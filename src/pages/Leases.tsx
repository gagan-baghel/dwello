import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { Badge, Modal, PageHeading } from "../components/ui";
import { LeaseForm } from "../components/forms";
import { EndLeaseForm } from "../components/forms/EndLeaseForm";
import {
  Details,
  RecordFilters,
  RecordsTable,
  useRecordSelection,
} from "../components/records";
import { useData } from "../lib/data";
import { leaseStatus, money, prettyDate } from "../lib/utils";

export function Leases() {
  const { leases, tenants, units, properties, user } = useData();
  const selection = useRecordSelection();
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<"new" | "end" | "renew" | null>(null);
  const filter = selection.params.get("status") ?? "All";
  const selected = leases.find((lease) => lease._id === selection.record);
  const canCreate =
    tenants.some((tenant) => !tenant.archived) &&
    units.some(
      (unit) =>
        !unit.unavailable &&
        properties.some(
          (property) => property._id === unit.propertyId && !property.archived,
        ),
    );
  const cutoff = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const rows = leases.map((lease) => {
    const unit = units.find((item) => item._id === lease.unitId);
    return {
      lease,
      unit,
      property: properties.find((item) => item._id === unit?.propertyId),
      tenant: tenants.find((item) => item._id === lease.tenantId),
      status: leaseStatus(lease),
    };
  });
  const visible = rows.filter(
    (row) =>
      (filter === "All" ||
        (filter === "Expiring"
          ? row.status === "Active" && row.lease.endDate <= cutoff
          : row.status === filter)) &&
      `${row.tenant?.name} ${row.property?.name} ${row.unit?.name}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const detail = rows.find((row) => row.lease._id === selected?._id);
  return (
    <>
      <PageHeading
        eyebrow="OCCUPANCY"
        title="Leases"
        description="Track lease terms, rent, and upcoming renewals."
      >
        <button
          className="btn btn-primary"
          onClick={() => setEditor("new")}
          disabled={!canCreate}
        >
          <Plus size={17} />
          Create lease
        </button>
      </PageHeading>
      {!canCreate && (
        <p className="form-callout">
          Create at least one{" "}
          <Link className="cell-link" to="/properties">
            rentable unit
          </Link>{" "}
          and one{" "}
          <Link className="cell-link" to="/tenants">
            tenant
          </Link>{" "}
          to add a lease.
        </p>
      )}
      <RecordFilters
        search={search}
        setSearch={setSearch}
        placeholder="Search tenant, property, or unit…"
      >
        <select
          aria-label="Lease status"
          value={filter}
          onChange={(e) => selection.setParam("status", e.target.value)}
        >
          {["All", "Active", "Upcoming", "Expiring", "Expired", "Ended"].map(
            (status) => (
              <option key={status}>{status}</option>
            ),
          )}
        </select>
      </RecordFilters>
      <RecordsTable
        key={JSON.stringify([filter, search])}
        rows={visible}
        headers={[
          "Tenant",
          "Property & unit",
          "Lease term",
          "Monthly rent",
          "Status",
          "Actions",
        ]}
        empty="No matching leases"
        description="Create a lease to connect a tenant to a rentable unit."
        renderRow={({ lease, tenant, property, unit, status }) => (
          <tr key={lease._id}>
            <td>
              <button
                className="cell-link"
                onClick={() => selection.select(lease._id)}
              >
                {tenant?.name ?? "Tenant"}
              </button>
            </td>
            <td>
              <strong>{property?.name}</strong>
              <small>{unit?.name}</small>
            </td>
            <td>
              {prettyDate(lease.startDate)}
              <small>to {prettyDate(lease.endDate)}</small>
            </td>
            <td>{money(lease.rent, user.currency)}</td>
            <td>
              <Badge>{status}</Badge>
            </td>
            <td>
              <button
                className="text-btn"
                onClick={() => selection.select(lease._id)}
              >
                View lease
              </button>
            </td>
          </tr>
        )}
      />
      {editor === "new" && <LeaseForm onClose={() => setEditor(null)} />}
      {detail && !editor && (
        <Modal
          title={detail.tenant?.name ?? "Lease details"}
          description={`${detail.property?.name} · ${detail.unit?.name}`}
          onClose={selection.close}
        >
          <Details
            entries={[
              ["Status", <Badge>{detail.status}</Badge>],
              ["Start date", prettyDate(detail.lease.startDate)],
              ["Scheduled end date", prettyDate(detail.lease.endDate)],
              ...(detail.lease.endedOn
                ? [
                    ["Last occupied day", prettyDate(detail.lease.endedOn)] as [
                      string,
                      string,
                    ],
                  ]
                : []),
              ["Monthly rent", money(detail.lease.rent, user.currency)],
              ["Deposit", money(detail.lease.deposit, user.currency)],
              ["Rent due day", detail.lease.dueDay],
              ["Notes", detail.lease.notes],
            ]}
          />
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={selection.close}>
              Close
            </button>
            {detail.status === "Active" &&
              !detail.unit?.unavailable &&
              !detail.property?.archived &&
              !detail.tenant?.archived && (
                <button
                  className="btn btn-primary"
                  onClick={() => setEditor("renew")}
                >
                  Renew lease
                </button>
              )}
            {["Active", "Upcoming"].includes(detail.status) && (
              <button
                className="btn btn-danger"
                onClick={() => setEditor("end")}
              >
                {detail.status === "Upcoming" ? "Cancel lease" : "End lease"}
              </button>
            )}
          </div>
        </Modal>
      )}
      {selected && editor === "renew" && (
        <LeaseForm renewal={selected} onClose={() => setEditor(null)} />
      )}
      {selected && editor === "end" && (
        <EndLeaseForm lease={selected} onClose={() => setEditor(null)} />
      )}
    </>
  );
}
