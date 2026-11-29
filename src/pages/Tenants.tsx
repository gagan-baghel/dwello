import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "convex/react";
import { Archive, Download, Mail, Pencil, Plus, RotateCcw } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { Avatar, Badge, Modal, PageHeading } from "../components/ui";
import { Confirm, LeaseForm, TenantForm } from "../components/forms";
import {
  Details,
  RecordFilters,
  RecordsTable,
  useRecordSelection,
} from "../components/records";
import { useData } from "../lib/data";
import {
  exportCsv,
  leaseStatus,
  occupiedToday,
  prettyDate,
} from "../lib/utils";

export function Tenants() {
  const { tenants, leases, units, properties } = useData();
  const archive = useMutation(api.tenants.archive);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Active");
  const [edit, setEdit] = useState<
    "new" | "current" | "archive" | "lease" | null
  >(null);
  const selection = useRecordSelection();
  const selected = tenants.find((item) => item._id === selection.record);
  const tenantLeases = leases.filter(
    (lease) => lease.tenantId === selected?._id,
  );
  const active = new Map(
    leases.filter(occupiedToday).map((lease) => [lease.tenantId, lease]),
  );
  const visible = tenants.filter(
    (tenant) =>
      (filter === "All" || tenant.archived === (filter === "Archived")) &&
      `${tenant.name} ${tenant.email} ${tenant.phone}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const location = (unitId?: string) => {
    const unit = units.find((entry) => entry._id === unitId);
    const property = properties.find((entry) => entry._id === unit?.propertyId);
    return unit && property ? property.name + " · " + unit.name : "Unassigned";
  };
  return (
    <>
      <PageHeading
        eyebrow="RESIDENTS"
        title="Tenants"
        description="Find contact details and rental history in one place."
      >
        <button
          className="btn btn-secondary"
          disabled={!visible.length}
          onClick={() =>
            exportCsv(
              "dwello-tenants.csv",
              ["Name", "Email", "Phone", "Current unit"],
              visible.map((t) => [
                t.name,
                t.email,
                t.phone,
                location(active.get(t._id)?.unitId),
              ]),
            )
          }
        >
          <Download size={16} />
          Export CSV
        </button>
        <button className="btn btn-primary" onClick={() => setEdit("new")}>
          <Plus size={17} />
          Add tenant
        </button>
      </PageHeading>
      <RecordFilters
        search={search}
        setSearch={setSearch}
        placeholder="Search name, email, or phone…"
      >
        <select
          aria-label="Tenant status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option>Active</option>
          <option>Archived</option>
          <option>All</option>
        </select>
      </RecordFilters>
      <RecordsTable
        key={JSON.stringify([filter, search])}
        rows={visible}
        headers={[
          "Tenant",
          "Current property & unit",
          "Phone",
          "Status",
          "Actions",
        ]}
        empty="No matching tenants"
        description="Add a tenant or update your filters to see their records."
        renderRow={(tenant, index) => (
          <tr key={tenant._id}>
            <td>
              <button
                className="identity-button"
                onClick={() => selection.select(tenant._id)}
              >
                <Avatar name={tenant.name} index={index} />
                <span>
                  <strong>{tenant.name}</strong>
                  <small>{tenant.email}</small>
                </span>
              </button>
            </td>
            <td>{location(active.get(tenant._id)?.unitId)}</td>
            <td>{tenant.phone || "—"}</td>
            <td>
              <Badge>
                {tenant.archived
                  ? "Archived"
                  : active.has(tenant._id)
                    ? "Active"
                    : "Unassigned"}
              </Badge>
            </td>
            <td>
              <button
                className="text-btn"
                onClick={() => selection.select(tenant._id)}
              >
                View tenant
              </button>
            </td>
          </tr>
        )}
      />
      {selected && !edit && (
        <Modal
          title={selected.name}
          description="Contact information and lease history"
          onClose={selection.close}
        >
          <Details
            entries={[
              [
                "Email",
                <a href={"mailto:" + selected.email} className="cell-link">
                  <Mail size={15} />
                  {selected.email}
                </a>,
              ],
              ["Phone", selected.phone],
              ["Emergency contact", selected.emergencyContact],
              ["Notes", selected.notes],
            ]}
          />
          <h3 className="modal-subtitle">Lease history</h3>
          {tenantLeases.length ? (
            tenantLeases.map((lease) => (
              <Link
                className="detail-line"
                key={lease._id}
                to={"/leases?record=" + lease._id}
              >
                <span>
                  <strong>{location(lease.unitId)}</strong>
                  <small>
                    {prettyDate(lease.startDate)} – {prettyDate(lease.endDate)}
                  </small>
                </span>
                <Badge>{leaseStatus(lease)}</Badge>
              </Link>
            ))
          ) : (
            <p className="muted">No leases on record.</p>
          )}
          <div className="modal-footer">
            <button
              className="btn btn-secondary"
              onClick={() => setEdit("archive")}
            >
              {selected.archived ? (
                <RotateCcw size={16} />
              ) : (
                <Archive size={16} />
              )}
              {selected.archived ? "Restore" : "Archive"}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setEdit("current")}
            >
              <Pencil size={16} />
              Edit tenant
            </button>
            {!selected.archived &&
              units.some(
                (unit) =>
                  !unit.unavailable &&
                  properties.some(
                    (p) => p._id === unit.propertyId && !p.archived,
                  ),
              ) && (
                <button
                  className="btn btn-primary"
                  onClick={() => setEdit("lease")}
                >
                  <Plus size={16} />
                  Create lease
                </button>
              )}
          </div>
        </Modal>
      )}
      {edit === "new" && <TenantForm onClose={() => setEdit(null)} />}
      {selected && edit === "current" && (
        <TenantForm tenant={selected} onClose={() => setEdit(null)} />
      )}
      {selected && edit === "archive" && (
        <Confirm
          title={selected.archived ? "Restore tenant?" : "Archive tenant?"}
          description="The tenant’s lease and payment history will remain available."
          label={selected.archived ? "Restore tenant" : "Archive tenant"}
          action={() =>
            archive({ id: selected._id, archived: !selected.archived })
          }
          onClose={() => setEdit(null)}
        />
      )}
      {selected && edit === "lease" && (
        <LeaseForm initialTenant={selected._id} onClose={() => setEdit(null)} />
      )}
    </>
  );
}
