import { useState } from "react";
import { Link } from "react-router-dom";
import { Clock3, MapPin, Plus, User, Wrench } from "lucide-react";
import { Badge, Empty, PageHeading } from "../components/ui";
import { TicketForm } from "../components/forms";
import { RecordFilters, useRecordSelection } from "../components/records";
import { useData } from "../lib/data";
import { money, prettyDate, today } from "../lib/utils";

const statuses = ["Open", "In progress", "Resolved"] as const;
const priorities = ["Urgent", "High", "Medium", "Low"];

export function Maintenance() {
  const { tickets, properties, units, user } = useData();
  const selection = useRecordSelection();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const priority = selection.params.get("priority") ?? "All";
  const selected = tickets.find((ticket) => ticket._id === selection.record);
  const hasProperties = properties.some((property) => !property.archived);
  const visible = tickets
    .filter((ticket) => {
      const property = properties.find((p) => p._id === ticket.propertyId);
      return (
        (priority === "All" || ticket.priority === priority) &&
        `${ticket.title} ${ticket.description} ${property?.name} ${ticket.assignee}`
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      );
    })
    .sort(
      (a, b) =>
        priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
        b.createdAt - a.createdAt,
    );
  return (
    <>
      <PageHeading
        eyebrow="OPERATIONS"
        title="Maintenance"
        description="Keep repairs moving, from first report through resolution."
      >
        <button
          className="btn btn-primary"
          disabled={!hasProperties}
          onClick={() => setAdding(true)}
        >
          <Plus size={17} />
          New request
        </button>
      </PageHeading>
      {!hasProperties && (
        <div className="panel">
          <Empty
            title="Start with a property"
            description="Add a property before opening a maintenance request."
          />
          <Link className="btn btn-secondary back-link" to="/properties">
            Go to properties
          </Link>
        </div>
      )}
      {hasProperties && (
        <>
          <RecordFilters
            search={search}
            setSearch={setSearch}
            placeholder="Find a request, property, or contractor…"
          >
            <select
              aria-label="Request priority"
              value={priority}
              onChange={(e) => selection.setParam("priority", e.target.value)}
            >
              {["All", ...priorities].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </RecordFilters>
          <div className="board">
            {statuses.map((status) => {
              const column = visible.filter(
                (ticket) => ticket.status === status,
              );
              return (
                <section className="board-column" key={status}>
                  <div className="board-heading">
                    <Badge>{status}</Badge>
                    <span>{column.length}</span>
                  </div>
                  {column.length ? (
                    column.map((ticket) => {
                      const property = properties.find(
                        (item) => item._id === ticket.propertyId,
                      );
                      const unit = units.find(
                        (item) => item._id === ticket.unitId,
                      );
                      const late =
                        ticket.dueDate &&
                        ticket.dueDate < today() &&
                        status !== "Resolved";
                      return (
                        <button
                          className="ticket-card"
                          key={ticket._id}
                          onClick={() => selection.select(ticket._id)}
                        >
                          <span className="ticket-meta">
                            <span>{ticket.category}</span>
                            <Badge>{ticket.priority}</Badge>
                          </span>
                          <strong>{ticket.title}</strong>
                          <span className="ticket-location">
                            <MapPin size={15} />
                            {property?.name}
                            {unit ? " · " + unit.name : ""}
                          </span>
                          {ticket.description && (
                            <span className="ticket-description">
                              {ticket.description}
                            </span>
                          )}
                          <span className="ticket-footer">
                            <span className={late ? "attention" : ""}>
                              <Clock3 size={14} />
                              {ticket.dueDate
                                ? prettyDate(ticket.dueDate)
                                : "No due date"}
                            </span>
                            {ticket.cost > 0 && (
                              <b>{money(ticket.cost, user.currency)}</b>
                            )}
                          </span>
                          <span className="ticket-assignee">
                            <User size={14} />
                            {ticket.assignee || "Unassigned"}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="board-empty">
                      <Wrench size={19} />
                      <p>No {status.toLowerCase()} requests</p>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
      {adding && <TicketForm onClose={() => setAdding(false)} />}
      {selected && <TicketForm ticket={selected} onClose={selection.close} />}
    </>
  );
}
