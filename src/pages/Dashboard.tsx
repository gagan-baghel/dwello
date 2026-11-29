import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  Building2,
  CalendarDays,
  CircleDollarSign,
  Home,
  MapPin,
  Plus,
  ScrollText,
  Wrench,
} from "lucide-react";
import { useData } from "../lib/data";
import {
  currentMonth,
  leaseStatus,
  occupiedToday,
  money,
  monthLabel,
  prettyDate,
  today,
} from "../lib/utils";
import { Badge, Empty, SectionHeader, Stat } from "../components/ui";
import { PropertyForm } from "../components/forms";

export function Dashboard() {
  const {
    user,
    properties,
    units,
    leases,
    tenants,
    invoices,
    tickets,
    activity,
  } = useData();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState(6);
  const month = currentMonth();
  const activeProperties = properties.filter((property) => !property.archived);
  const rentable = units.filter(
    (unit) =>
      !unit.unavailable &&
      activeProperties.some((property) => property._id === unit.propertyId),
  );
  const activeLeases = leases.filter(
    (lease) => leaseStatus(lease) === "Active",
  );
  const occupiedIds = new Set(
    leases.filter(occupiedToday).map((lease) => lease.unitId),
  );
  const occupied = rentable.filter((unit) => occupiedIds.has(unit._id)).length;
  const occupancy = rentable.length
    ? Math.round((occupied / rentable.length) * 100)
    : 0;
  const currentInvoices = invoices.filter(
    (invoice) => invoice.period === month,
  );
  const monthly = currentInvoices.reduce(
    (total, invoice) => total + invoice.paid,
    0,
  );
  const billed = currentInvoices.reduce(
    (total, invoice) => total + invoice.amount,
    0,
  );
  const overdue = invoices.reduce(
    (total, invoice) =>
      total + (invoice.dueDate < today() ? invoice.amount - invoice.paid : 0),
    0,
  );
  const open = tickets.filter((ticket) => ticket.status !== "Resolved");
  const urgent = open.filter((ticket) => ticket.priority === "Urgent");
  const inThirtyDays = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const renewals = activeLeases
    .filter((lease) => lease.endDate <= inThirtyDays)
    .sort((a, b) => a.endDate.localeCompare(b.endDate));
  const chart = Array.from({ length: range }, (_, index) => {
    const date = new Date(month + "-15T12:00:00Z");
    date.setUTCMonth(date.getUTCMonth() + index - range + 1);
    const period = date.toISOString().slice(0, 7);
    const rows = invoices.filter((invoice) => invoice.period === period);
    return {
      period,
      label: monthLabel(period).split(" ")[0].slice(0, 3),
      billed: rows.reduce((sum, invoice) => sum + invoice.amount, 0),
      paid: rows.reduce((sum, invoice) => sum + invoice.paid, 0),
    };
  });
  const max = Math.max(...chart.map((point) => point.billed), 1);
  const fmt = (amount: number, compact = false) =>
    money(amount, user.currency, compact);

  return (
    <>
      <section className="dashboard-hero">
        <div className="hero-content">
          <span className="hero-kicker">
            <CalendarDays size={15} />
            {prettyDate(today())}
          </span>
          <h1>
            Welcome back, {user.name?.trim().split(/\s+/)[0] ?? "manager"}.
          </h1>
          <p>Here’s what’s happening across your portfolio today.</p>
          <button className="btn hero-button" onClick={() => setAdding(true)}>
            <Plus size={17} />
            Add property
          </button>
        </div>
      </section>
      <div className="stat-grid dashboard-stats">
        <Stat
          label="Properties"
          value={activeProperties.length}
          detail={`${rentable.length} rentable units`}
          icon={<Building2 size={19} />}
        />
        <Stat
          label="Occupancy rate"
          value={`${occupancy}%`}
          detail={`${occupied} of ${rentable.length} units occupied`}
          icon={<Home size={19} />}
        />
        <Stat
          label="Rent collected"
          value={fmt(monthly)}
          detail={`${fmt(billed)} invoiced this month`}
          icon={<CircleDollarSign size={19} />}
        />
        <Stat
          label="Open maintenance"
          value={open.length}
          detail={
            urgent.length ? (
              <span className="attention">{urgent.length} urgent</span>
            ) : (
              "No urgent requests"
            )
          }
          icon={<Wrench size={19} />}
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="section-heading">
            <div>
              <h2>Rent collection</h2>
              <p>Invoiced and collected by rent period</p>
            </div>
            <select
              aria-label="Chart time range"
              value={range}
              onChange={(event) => setRange(Number(event.target.value))}
            >
              <option value={6}>Last 6 months</option>
              <option value={3}>Last 3 months</option>
            </select>
          </div>
          <div className="chart-value">
            <strong>{fmt(monthly)}</strong>
            <span>{monthLabel(month)}</span>
          </div>
          <div
            className="chart"
            role="group"
            aria-label="Rent billed and collected by month"
          >
            <div className="chart-axis" aria-hidden="true">
              {[1, 0.75, 0.5, 0.25, 0].map((fraction) => (
                <span key={fraction}>
                  {fmt(Math.round(max * fraction), true)}
                </span>
              ))}
            </div>
            <div className="chart-plot">
              <div className="chart-lines" aria-hidden="true">
                {Array.from({ length: 5 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
              <div className="chart-bars">
                {chart.map((point) => (
                  <Link
                    to={"/rent?month=" + point.period}
                    className="chart-slot"
                    key={point.period}
                    title={`${monthLabel(point.period)} · ${fmt(point.paid)} collected of ${fmt(point.billed)} invoiced`}
                    aria-label={`${monthLabel(point.period)}, ${fmt(point.paid)} collected of ${fmt(point.billed)}. Open ledger.`}
                  >
                    <span className="chart-pair">
                      <i style={{ height: `${(point.billed / max) * 100}%` }} />
                      <i style={{ height: `${(point.paid / max) * 100}%` }} />
                    </span>
                    <span>{point.label}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <div className="chart-legend">
            <span>
              <i />
              Invoiced
            </span>
            <span>
              <i />
              Collected
            </span>
          </div>
        </section>
        <section className="panel attention-panel">
          <SectionHeader
            title="Needs attention"
            subtitle="Follow up before things pile up."
          />
          <Link className="attention-row" to="/rent?status=Overdue">
            <span className="summary-icon summary-red">
              <AlertCircle size={18} />
            </span>
            <span>
              <strong>Overdue rent</strong>
              <small>Across all months</small>
            </span>
            <b>{fmt(overdue)}</b>
          </Link>
          <Link className="attention-row" to="/leases?status=Expiring">
            <span className="summary-icon summary-amber">
              <ScrollText size={18} />
            </span>
            <span>
              <strong>Leases expiring</strong>
              <small>In the next 30 days</small>
            </span>
            <b>{renewals.length}</b>
          </Link>
          <Link className="attention-row" to="/maintenance?priority=Urgent">
            <span className="summary-icon summary-green">
              <Wrench size={18} />
            </span>
            <span>
              <strong>Urgent repairs</strong>
              <small>Open or in progress</small>
            </span>
            <b>{urgent.length}</b>
          </Link>
          {renewals[0] && (
            <div className="renewal-note">
              <CalendarDays size={16} />
              <span>
                Next renewal:{" "}
                <strong>
                  {tenants.find((t) => t._id === renewals[0].tenantId)?.name}
                </strong>
                <br />
                {prettyDate(renewals[0].endDate)}
              </span>
            </div>
          )}
        </section>
      </div>
      <div className="dashboard-grid lower-grid">
        <section className="panel">
          <SectionHeader
            title="Your properties"
            subtitle="A quick look at your portfolio"
            action="View all"
            onAction={() => navigate("/properties")}
          />
          {activeProperties.length ? (
            activeProperties.slice(0, 4).map((property) => {
              const propertyUnits = rentable.filter(
                (unit) => unit.propertyId === property._id,
              );
              const filled = propertyUnits.filter((unit) =>
                occupiedIds.has(unit._id),
              ).length;
              return (
                <Link
                  key={property._id}
                  to={"/properties/" + property._id}
                  className="property-row"
                >
                  <img src={property.image} alt="" loading="lazy" />
                  <span>
                    <strong>{property.name}</strong>
                    <small>
                      <MapPin size={13} />
                      {property.city}
                    </small>
                  </span>
                  <Badge
                    tone={
                      filled === propertyUnits.length && filled
                        ? "green"
                        : "gray"
                    }
                  >
                    {filled} / {propertyUnits.length} occupied
                  </Badge>
                </Link>
              );
            })
          ) : (
            <Empty
              title="Your portfolio starts here"
              description="Add a property to start tracking occupancy and rent."
              action="Add property"
              onAction={() => setAdding(true)}
            />
          )}
        </section>
        <section className="panel">
          <SectionHeader
            title="Recent activity"
            subtitle="Latest changes in your workspace"
          />
          {activity.length ? (
            activity.slice(0, 5).map((item) => (
              <div className="activity-row" key={item._id}>
                <span className="summary-icon summary-green">
                  <Activity size={16} />
                </span>
                <span>
                  <strong>{item.text}</strong>
                  <small>
                    {new Date(item.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </small>
                </span>
              </div>
            ))
          ) : (
            <p className="panel-empty">Updates will appear here as you work.</p>
          )}
        </section>
      </div>
      {adding && (
        <PropertyForm
          onClose={() => setAdding(false)}
          onSaved={(id) => navigate("/properties/" + id)}
        />
      )}
    </>
  );
}
