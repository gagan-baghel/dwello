import { useRef, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { Bookmark, LogOut, MapPin } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { FormShell, text } from "../components/forms/FormShell";
import { RecordsTable } from "../components/records";
import { useWorkspaceQuery } from "../lib/data";
import {
  Badge,
  Empty,
  Field,
  Loading,
  Logo,
  Modal,
  PageHeading,
  SectionHeader,
} from "../components/ui";
import {
  errorText,
  invoiceStatus,
  money,
  monthLabel,
  prettyDate,
  today,
} from "../lib/utils";

export function RoleDemo({ currency }: { currency?: string }) {
  const data = useWorkspaceQuery(api.workspace.roleOverview);
  const { signOut } = useAuthActions();
  const reportIssue = useMutation(api.maintenance.reportIssue);
  const setShortlistedRental = useMutation(api.workspace.setShortlistedRental);
  const [reporting, setReporting] = useState(false);
  const [shortlistOnly, setShortlistOnly] = useState(false);
  const [saving, setSaving] = useState<Id<"units"> | null>(null);
  const [selectedUnit, setSelectedUnit] = useState<Id<"units"> | null>(null);
  const detailsTrigger = useRef<HTMLButtonElement | null>(null);
  if (!data) return <Loading text="Opening your demo…" />;
  const fmt = (amount: number) => money(amount, currency);
  const tenant = data.role === "tenant";
  const date = today();
  const rentals = data.role === "broker" ? data.listings : [];
  const shortlist = rentals.filter((listing) => listing.shortlisted);
  const visibleRentals = shortlistOnly ? shortlist : rentals;
  const selectedRental = rentals.find((rental) => rental.id === selectedUnit);
  return (
    <>
      <header className="topbar">
        <Logo />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() =>
            void signOut().catch((error) => toast.error(errorText(error)))
          }
        >
          <LogOut size={16} /> Sign out
        </button>
      </header>
      <main className="main-content">
        <PageHeading
          eyebrow={tenant ? "TENANT DEMO" : "BROKER DEMO"}
          title={tenant ? "My home" : "Available rentals"}
          description={
            tenant
              ? "View your lease and rent statements, and track repairs."
              : "Browse available units and save them to your shortlist."
          }
        >
          {!tenant && (
            <button
              type="button"
              className={`btn ${shortlistOnly ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={shortlistOnly}
              onClick={() => setShortlistOnly(!shortlistOnly)}
            >
              <Bookmark size={16} /> Shortlist ({shortlist.length})
            </button>
          )}
        </PageHeading>
        {data.role === "tenant" ? (
          <>
            <div className="panel">
              <SectionHeader
                title={`${data.home.property} · ${data.home.unit}`}
                subtitle={`${data.home.address}, ${data.home.city}`}
              />
              <dl className="role-demo-terms">
                <div>
                  <dt>Lease start</dt>
                  <dd>{prettyDate(data.home.startDate)}</dd>
                </div>
                <div>
                  <dt>Lease end</dt>
                  <dd>{prettyDate(data.home.endDate)}</dd>
                </div>
                <div>
                  <dt>Monthly rent</dt>
                  <dd>{fmt(data.home.rent)}</dd>
                </div>
              </dl>
            </div>
            <div className="dashboard-grid">
              <section>
                <SectionHeader title="Rent statements" />
                <RecordsTable
                  headers={["Month", "Due", "Balance", "Status"]}
                  rows={data.invoices}
                  empty="No rent statements"
                  description="Rent statements will appear here when issued."
                  renderRow={(invoice) => (
                    <tr key={invoice._id}>
                      <td>{monthLabel(invoice.period)}</td>
                      <td>{prettyDate(invoice.dueDate)}</td>
                      <td>{fmt(invoice.amount - invoice.paid)}</td>
                      <td>
                        <Badge>{invoiceStatus(invoice, date)}</Badge>
                      </td>
                    </tr>
                  )}
                />
              </section>
              <section>
                <SectionHeader
                  title="Maintenance requests"
                  action="Report an issue"
                  onAction={() => setReporting(true)}
                />
                <RecordsTable
                  headers={["Request", "Status"]}
                  rows={data.tickets}
                  empty="No maintenance requests"
                  description="Requests for your unit will appear here."
                  renderRow={(ticket) => (
                    <tr key={ticket._id}>
                      <td>{ticket.title}</td>
                      <td>
                        <Badge>{ticket.status}</Badge>
                      </td>
                    </tr>
                  )}
                />
              </section>
            </div>
            {reporting && (
              <FormShell
                title="Report a maintenance issue"
                description={`Your request will be filed for ${data.home.property}, ${data.home.unit}.`}
                submit="Submit request"
                onClose={() => setReporting(false)}
                onSave={(form) =>
                  reportIssue({
                    title: text(form, "title"),
                    description: text(form, "description"),
                  })
                }
              >
                <Field label="Issue title" full>
                  <input name="title" required maxLength={160} />
                </Field>
                <Field label="Description" full>
                  <textarea name="description" maxLength={4000} />
                </Field>
              </FormShell>
            )}
          </>
        ) : visibleRentals.length ? (
          <div className="property-grid">
            {visibleRentals.map(
              ({
                id,
                property,
                unit,
                beds,
                baths,
                sqft,
                rent,
                shortlisted,
              }) => (
                <article className="property-card rental-card" key={id}>
                  <div className="property-photo">
                    <img src={property.image} alt="" loading="lazy" />
                    <Badge tone="green">Available</Badge>
                  </div>
                  <div className="property-card-content">
                    <h2>
                      {property.name} · {unit}
                    </h2>
                    <p>
                      <MapPin size={15} /> {property.address}, {property.city}
                    </p>
                    <div className="occupancy-label">
                      <span>
                        {beds} bed · {baths} bath · {sqft.toLocaleString()} sq
                        ft
                      </span>
                      <strong>{fmt(rent)} / mo</strong>
                    </div>
                    <div className="rental-card-actions">
                      <button
                        type="button"
                        className="btn btn-secondary rental-details-trigger"
                        aria-haspopup="dialog"
                        aria-label={`View details for ${property.name}, ${unit}`}
                        onClick={(event) => {
                          detailsTrigger.current = event.currentTarget;
                          setSelectedUnit(id);
                        }}
                      >
                        View details
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary rental-shortlist-action"
                        disabled={saving !== null}
                        aria-busy={saving === id}
                        onClick={async () => {
                          setSaving(id);
                          try {
                            await setShortlistedRental({
                              unitId: id,
                              saved: !shortlisted,
                            });
                          } catch (error) {
                            toast.error(errorText(error));
                          } finally {
                            setSaving(null);
                          }
                        }}
                      >
                        <Bookmark
                          size={16}
                          fill={shortlisted ? "currentColor" : "none"}
                        />
                        {shortlisted
                          ? "Remove from shortlist"
                          : "Save to shortlist"}
                      </button>
                    </div>
                  </div>
                </article>
              ),
            )}
          </div>
        ) : (
          <div className="panel">
            <Empty
              title={
                shortlistOnly
                  ? "Your shortlist is empty"
                  : "No available rentals"
              }
              description={
                shortlistOnly
                  ? "Turn off the shortlist filter to browse and save rentals."
                  : "Vacant units will appear here when they are available."
              }
            />
          </div>
        )}
        {selectedRental && (
          <Modal
            title={`${selectedRental.property.name} · ${selectedRental.unit}`}
            description={`${selectedRental.property.address}, ${selectedRental.property.city}`}
            onClose={() => setSelectedUnit(null)}
            returnFocusTo={detailsTrigger.current}
          >
            <img
              className="rental-details-photo"
              src={selectedRental.property.image}
              alt={selectedRental.property.name}
            />
            <dl className="detail-list">
              <div>
                <dt>Monthly rent</dt>
                <dd>{fmt(selectedRental.rent)}</dd>
              </div>
              <div>
                <dt>Availability</dt>
                <dd>
                  <Badge tone="green">Available</Badge>
                </dd>
              </div>
              <div>
                <dt>Bedrooms</dt>
                <dd>{selectedRental.beds}</dd>
              </div>
              <div>
                <dt>Bathrooms</dt>
                <dd>{selectedRental.baths}</dd>
              </div>
              <div>
                <dt>Floor area</dt>
                <dd>{selectedRental.sqft.toLocaleString()} sq ft</dd>
              </div>
            </dl>
          </Modal>
        )}
      </main>
    </>
  );
}
