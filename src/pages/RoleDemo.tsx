import { useAuthActions } from "@convex-dev/auth/react";
import { LogOut, MapPin } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { RecordsTable } from "../components/records";
import { useWorkspaceQuery } from "../lib/data";
import {
  Badge,
  Empty,
  Loading,
  Logo,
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
  if (!data) return <Loading text="Opening your demo…" />;
  const fmt = (amount: number) => money(amount, currency);
  const tenant = data.role === "tenant";
  const date = today();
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
              ? "View your lease, rent statements, and maintenance requests."
              : "Browse available units in the sample portfolio."
          }
        />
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
                <SectionHeader title="Maintenance requests" />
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
          </>
        ) : data.listings.length ? (
          <div className="property-grid">
            {data.listings.map(
              ({ id, property, unit, beds, baths, sqft, rent }) => (
                <article className="property-card" key={id}>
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
                  </div>
                </article>
              ),
            )}
          </div>
        ) : (
          <div className="panel">
            <Empty
              title="No available rentals"
              description="Vacant units will appear here when they are available."
            />
          </div>
        )}
      </main>
    </>
  );
}
