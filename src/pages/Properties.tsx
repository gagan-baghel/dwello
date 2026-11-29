import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation } from "convex/react";
import {
  Archive,
  Building2,
  ChevronLeft,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import {
  Badge,
  Empty,
  PageHeading,
  SearchInput,
  SectionHeader,
} from "../components/ui";
import {
  Confirm,
  LeaseForm,
  PropertyForm,
  TicketForm,
  UnitForm,
} from "../components/forms";
import { useData } from "../lib/data";
import { leaseStatus, money } from "../lib/utils";

export function Properties() {
  const { properties, units, leases } = useData();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Active");
  const [layout, setLayout] = useState("grid");
  const [adding, setAdding] = useState(false);
  const occupied = new Set(
    leases
      .filter((lease) => leaseStatus(lease) === "Active")
      .map((lease) => lease.unitId),
  );
  const results = properties.filter(
    (property) =>
      (status === "All" || property.archived === (status === "Archived")) &&
      [property.name, property.city, property.address]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="PORTFOLIO"
        title="Properties"
        description="Manage your buildings and the units within them."
      >
        <button className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={17} />
          Add property
        </button>
      </PageHeading>
      <div className="toolbar">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search properties…"
        />
        <select
          aria-label="Property status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option>Active</option>
          <option>Archived</option>
          <option>All</option>
        </select>
        <div className="segmented">
          <button
            className={layout === "grid" ? "selected" : ""}
            onClick={() => setLayout("grid")}
            aria-label="Grid view"
            aria-pressed={layout === "grid"}
          >
            <LayoutGrid size={17} />
          </button>
          <button
            className={layout === "list" ? "selected" : ""}
            onClick={() => setLayout("list")}
            aria-label="List view"
            aria-pressed={layout === "list"}
          >
            <List size={17} />
          </button>
        </div>
      </div>
      {results.length ? (
        <div className={layout === "grid" ? "property-grid" : "property-list"}>
          {results.map((property) => {
            const available = units.filter(
              (unit) => unit.propertyId === property._id && !unit.unavailable,
            );
            const filled = available.filter((unit) =>
              occupied.has(unit._id),
            ).length;
            return (
              <Link
                className="property-card"
                to={"/properties/" + property._id}
                key={property._id}
              >
                <div className="property-photo">
                  <img src={property.image} alt="" loading="lazy" />
                  <Badge tone={property.archived ? "gray" : "green"}>
                    {property.archived ? "Archived" : property.type}
                  </Badge>
                </div>
                <div className="property-card-content">
                  <h2>{property.name}</h2>
                  <p>
                    <MapPin size={15} />
                    {property.address}, {property.city}
                  </p>
                  <div className="occupancy-label">
                    <span>Occupancy</span>
                    <strong>
                      {filled} / {available.length} units
                    </strong>
                  </div>
                  <progress
                    aria-label="Occupied units"
                    max={available.length || 1}
                    value={filled}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="panel">
          <Empty
            title={
              properties.length
                ? "No matching properties"
                : "Add your first property"
            }
            description={
              properties.length
                ? "Try a different search or status."
                : "Create a property, then add the units you rent out."
            }
            action={!properties.length ? "Add property" : undefined}
            onAction={() => setAdding(true)}
          />
        </div>
      )}
      {adding && (
        <PropertyForm
          onClose={() => setAdding(false)}
          onSaved={(id) => navigate("/properties/" + id)}
        />
      )}
    </>
  );
}

export function PropertyDetails() {
  const { id } = useParams();
  const { properties, units, tenants, leases, tickets, user } = useData();
  const archive = useMutation(api.properties.archive);
  const property = properties.find((item) => item._id === id);
  const [editor, setEditor] = useState<
    "property" | "unit" | "archive" | "ticket" | "lease" | null
  >(null);
  const [unit, setUnit] = useState<Doc<"units">>();
  const close = () => setEditor(null);
  if (!property)
    return (
      <div className="panel">
        <Empty
          title="Property unavailable"
          description="This property does not exist in your workspace."
        />
        <Link className="btn btn-secondary back-link" to="/properties">
          Back to properties
        </Link>
      </div>
    );
  const propertyUnits = units.filter(
    (item) => item.propertyId === property._id,
  );
  const propertyTickets = tickets.filter(
    (item) => item.propertyId === property._id && item.status !== "Resolved",
  );
  const openUnit = (entry?: Doc<"units">) => {
    setUnit(entry);
    setEditor("unit");
  };
  const address = property.address + ", " + property.city;
  return (
    <>
      <Link className="back-link" to="/properties">
        <ChevronLeft size={17} />
        Properties
      </Link>
      <PageHeading title={property.name} description={address}>
        <button
          className="btn btn-secondary"
          onClick={() => setEditor("property")}
        >
          <Pencil size={16} />
          Edit property
        </button>
        <button
          className="btn btn-primary"
          disabled={property.archived}
          onClick={() => openUnit()}
        >
          <Plus size={17} />
          Add unit
        </button>
      </PageHeading>
      <div className="property-detail-grid">
        <section className="panel">
          <SectionHeader
            title="Units"
            subtitle={`${propertyUnits.length} spaces at this property`}
          />
          {propertyUnits.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Unit</th>
                    <th>Status</th>
                    <th>Tenant</th>
                    <th>Market rent</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {propertyUnits.map((entry) => {
                    const lease = leases.find(
                      (item) =>
                        item.unitId === entry._id &&
                        leaseStatus(item) === "Active",
                    );
                    const tenant = tenants.find(
                      (item) => item._id === lease?.tenantId,
                    );
                    const status = entry.unavailable
                      ? "Unavailable"
                      : lease
                        ? "Occupied"
                        : "Vacant";
                    return (
                      <tr key={entry._id}>
                        <td>
                          <strong>{entry.name}</strong>
                          <small>
                            {entry.beds} bed · {entry.baths} bath ·{" "}
                            {entry.sqft.toLocaleString()} sq ft
                          </small>
                        </td>
                        <td>
                          <Badge>{status}</Badge>
                        </td>
                        <td>
                          {tenant ? (
                            <Link
                              className="cell-link"
                              to={"/tenants?record=" + tenant._id}
                            >
                              {tenant.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td>{money(entry.rent, user.currency)}</td>
                        <td>
                          <div className="row-actions">
                            <button
                              className="icon-btn"
                              aria-label={"Edit " + entry.name}
                              disabled={property.archived}
                              onClick={() => openUnit(entry)}
                            >
                              <Pencil size={16} />
                            </button>
                            {status === "Vacant" &&
                              !property.archived &&
                              tenants.some((t) => !t.archived) && (
                                <button
                                  className="text-btn"
                                  onClick={() => {
                                    setUnit(entry);
                                    setEditor("lease");
                                  }}
                                >
                                  New lease
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="No units yet"
              description="Add a rentable space to start tracking occupancy and rent."
              action={property.archived ? undefined : "Add unit"}
              onAction={() => openUnit()}
            />
          )}
        </section>
        <section className="panel property-side">
          <img src={property.image} alt={property.name + " exterior"} />
          <div>
            <Badge>{property.archived ? "Archived" : property.type}</Badge>
            <h2>Property details</h2>
            <p>
              <MapPin size={16} />
              {address}
            </p>
            {property.notes && <p className="notes">{property.notes}</p>}
            <button
              className="btn btn-secondary"
              onClick={() => setEditor("archive")}
            >
              {property.archived ? (
                <RotateCcw size={15} />
              ) : (
                <Archive size={15} />
              )}
              {property.archived ? "Restore property" : "Archive property"}
            </button>
          </div>
        </section>
      </div>
      <section className="panel property-maintenance">
        <SectionHeader
          title="Open maintenance"
          subtitle="Requests associated with this property"
          action={property.archived ? undefined : "New request"}
          onAction={() => setEditor("ticket")}
        />
        {propertyTickets.length ? (
          propertyTickets.map((ticket) => (
            <Link
              className="property-row"
              to={"/maintenance?record=" + ticket._id}
              key={ticket._id}
            >
              <span className="summary-icon summary-amber">
                <Building2 size={17} />
              </span>
              <span>
                <strong>{ticket.title}</strong>
                <small>{ticket.category}</small>
              </span>
              <Badge>{ticket.status}</Badge>
            </Link>
          ))
        ) : (
          <p className="panel-empty">No open requests at this property.</p>
        )}
      </section>
      {editor === "property" && (
        <PropertyForm property={property} onClose={close} />
      )}
      {editor === "unit" && (
        <UnitForm propertyId={property._id} unit={unit} onClose={close} />
      )}
      {editor === "lease" && (
        <LeaseForm initialUnit={unit?._id} onClose={close} />
      )}
      {editor === "ticket" && (
        <TicketForm initialProperty={property._id} onClose={close} />
      )}
      {editor === "archive" && (
        <Confirm
          title={property.archived ? "Restore property?" : "Archive property?"}
          description={
            property.archived
              ? "This property will appear in your active portfolio again."
              : "This hides the property from your active portfolio and preserves its history."
          }
          label={property.archived ? "Restore property" : "Archive property"}
          action={() =>
            archive({
              id: property._id as Id<"properties">,
              archived: !property.archived,
            })
          }
          onClose={close}
        />
      )}
    </>
  );
}
