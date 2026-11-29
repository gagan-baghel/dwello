import { useEffect, useState } from "react";
import {
  Authenticated,
  AuthLoading,
  Unauthenticated,
  useQuery,
} from "convex/react";
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Building2,
  LayoutDashboard,
  Users,
  ScrollText,
  Wallet,
  Wrench,
  Settings2,
  Search,
  Menu,
  X,
  ChevronDown,
  Plus,
  Command,
  Bell,
  PanelTop,
  CircleHelp,
  type LucideIcon,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import { DataProvider, useData } from "./lib/data";
import { AuthPage, Onboarding } from "./pages/Auth";
import { Dashboard } from "./pages/Dashboard";
import { Properties, PropertyDetails } from "./pages/Properties";
import { Tenants } from "./pages/Tenants";
import { Leases } from "./pages/Leases";
import { Rent } from "./pages/Rent";
import { Maintenance } from "./pages/Maintenance";
import { Settings } from "./pages/Settings";
import { Avatar, Loading, Logo, Modal, SearchInput } from "./components/ui";
import {
  PropertyForm,
  TenantForm,
  LeaseForm,
  TicketForm,
} from "./components/forms";
import { leaseStatus, today } from "./lib/utils";

const navigation: { label: string; path: string; icon: LucideIcon }[] = [
  { label: "Overview", path: "/", icon: LayoutDashboard },
  { label: "Properties", path: "/properties", icon: Building2 },
  { label: "Tenants", path: "/tenants", icon: Users },
  { label: "Leases", path: "/leases", icon: ScrollText },
  { label: "Rent ledger", path: "/rent", icon: Wallet },
  { label: "Maintenance", path: "/maintenance", icon: Wrench },
];

function Workspace() {
  const user = useQuery(api.users.current);
  if (!user) return <Loading text="Opening your workspace…" />;
  if (!user.initialized) return <Onboarding />;
  return (
    <DataProvider user={user}>
      <Shell />
    </DataProvider>
  );
}

function Shell() {
  const { user, properties, units, tenants, leases, tickets } = useData();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [mobileNav, setMobileNav] = useState(false);
  const [overlay, setOverlay] = useState<
    | "search"
    | "notices"
    | "help"
    | "new"
    | "property"
    | "tenant"
    | "lease"
    | "ticket"
    | null
  >(null);
  const [search, setSearch] = useState("");
  const close = () => setOverlay(null);
  const current = navigation.find(
    (item) =>
      item.path === pathname ||
      (item.path !== "/" && pathname.startsWith(item.path + "/")),
  );
  const urgent = tickets.filter(
    (ticket) =>
      ticket.status !== "Resolved" &&
      (ticket.priority === "Urgent" ||
        (ticket.dueDate && ticket.dueDate < today())),
  );
  const expiry = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const expiring = leases.filter(
    (lease) => leaseStatus(lease) === "Active" && lease.endDate <= expiry,
  );
  const matches = [
    ...properties.map((item) => ({
      id: item._id,
      title: item.name,
      description: item.address,
      path: "/properties/" + item._id,
      icon: Building2,
    })),
    ...tenants.map((item) => ({
      id: item._id,
      title: item.name,
      description: item.email,
      path: "/tenants?record=" + item._id,
      icon: Users,
    })),
    ...tickets.map((item) => ({
      id: item._id,
      title: item.title,
      description: item.category,
      path: "/maintenance?record=" + item._id,
      icon: Wrench,
    })),
  ]
    .filter((item) =>
      (item.title + " " + item.description)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    )
    .slice(0, 8);
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearch("");
        setOverlay("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  const go = (path: string) => {
    close();
    navigate(path);
  };
  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {mobileNav && (
        <button
          className="mobile-scrim"
          aria-label="Close navigation"
          onClick={() => setMobileNav(false)}
        />
      )}
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <Link
          to="/"
          className="sidebar-brand"
          onClick={() => setMobileNav(false)}
        >
          <Logo />
        </Link>
        <button
          className="workspace-picker"
          onClick={() => {
            setMobileNav(false);
            navigate("/settings");
          }}
        >
          <span className="workspace-icon">
            <Building2 size={19} />
          </span>
          <span>
            <strong>{user.company}</strong>
            <small>Management workspace</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <nav aria-label="Main navigation">
          <div className="nav-caption">WORKSPACE</div>
          {navigation.map(({ label, path, icon: Icon }) => (
            <NavLink
              to={path}
              end={path === "/"}
              key={path}
              onClick={() => setMobileNav(false)}
            >
              <Icon size={19} />
              {label}
              {path === "/maintenance" && urgent.length > 0 && (
                <span className="nav-count">{urgent.length}</span>
              )}
            </NavLink>
          ))}
          <div className="nav-caption nav-secondary">PREFERENCES</div>
          <NavLink to="/settings" onClick={() => setMobileNav(false)}>
            <Settings2 size={19} />
            Settings
          </NavLink>
        </nav>
        <div className="sidebar-bottom">
          <button
            className="help-link"
            onClick={() => {
              setMobileNav(false);
              setOverlay("help");
            }}
          >
            <CircleHelp size={18} />
            Workspace guide
          </button>
          <Link
            to="/settings"
            className="sidebar-user"
            onClick={() => setMobileNav(false)}
          >
            <Avatar name={user.name ?? "Manager"} />
            <span>
              <strong>{user.name}</strong>
              <small>
                {user.isDemo ? "Demo workspace" : "Property manager"}
              </small>
            </span>
            <ChevronDown size={15} />
          </Link>
        </div>
      </aside>
      <div className="shell-body">
        <header className="topbar">
          <div className="topbar-location">
            <button
              className="icon-btn mobile-menu"
              onClick={() => setMobileNav(!mobileNav)}
              aria-label={mobileNav ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileNav}
            >
              {mobileNav ? <X /> : <Menu />}
            </button>
            <PanelTop size={16} className="desktop-icon" />
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{current?.label ?? "Settings"}</strong>
          </div>
          <div className="topbar-actions">
            <button
              className="global-search"
              onClick={() => {
                setSearch("");
                setOverlay("search");
              }}
              aria-label="Search workspace"
            >
              <Search size={17} />
              <span>Search anything</span>
              <kbd>
                <Command size={11} /> K
              </kbd>
            </button>
            <button
              className="icon-btn notice-btn"
              onClick={() => setOverlay("notices")}
              aria-label="Notifications"
            >
              <Bell size={19} />
              {urgent.length + expiring.length > 0 && <i />}
            </button>
            <button
              className="btn btn-primary quick-new"
              aria-label="Create new record"
              onClick={() => setOverlay("new")}
            >
              <Plus size={17} />
              <span>New</span>
            </button>
          </div>
        </header>
        <main className="main-content" id="main-content">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="properties" element={<Properties />} />
            <Route path="properties/:id" element={<PropertyDetails />} />
            <Route path="tenants" element={<Tenants />} />
            <Route path="leases" element={<Leases />} />
            <Route path="rent" element={<Rent />} />
            <Route path="maintenance" element={<Maintenance />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      {overlay === "search" && (
        <Modal
          title="Search workspace"
          description="Find a property, tenant, or maintenance request."
          onClose={close}
        >
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search by name, address, or issue…"
          />
          <div className="command-results">
            {matches.length ? (
              matches.map(({ id, title, description, path, icon: Icon }) => (
                <button key={id} onClick={() => go(path)}>
                  <Icon size={18} />
                  <span>
                    <strong>{title}</strong>
                    <small>{description}</small>
                  </span>
                </button>
              ))
            ) : (
              <p className="muted">No matching records.</p>
            )}
          </div>
        </Modal>
      )}
      {overlay === "notices" && (
        <Modal
          title="Needs your attention"
          description="Urgent repairs, overdue maintenance, and upcoming lease renewals."
          onClose={close}
        >
          <div className="command-results">
            {urgent.map((ticket) => (
              <button
                key={ticket._id}
                onClick={() => go("/maintenance?record=" + ticket._id)}
              >
                <Wrench size={18} />
                <span>
                  <strong>{ticket.title}</strong>
                  <small>
                    {ticket.priority} priority ·{" "}
                    {properties.find((p) => p._id === ticket.propertyId)?.name}
                  </small>
                </span>
              </button>
            ))}
            {expiring.map((lease) => (
              <button
                key={lease._id}
                onClick={() => go("/leases?record=" + lease._id)}
              >
                <ScrollText size={18} />
                <span>
                  <strong>
                    {tenants.find((t) => t._id === lease.tenantId)?.name}
                  </strong>
                  <small>Lease ends {lease.endDate}</small>
                </span>
              </button>
            ))}
            {!urgent.length && !expiring.length && (
              <p className="muted">You’re all caught up.</p>
            )}
          </div>
        </Modal>
      )}
      {overlay === "new" && (
        <Modal
          title="Create a record"
          description="Choose what you’d like to add to your workspace."
          onClose={close}
        >
          <div className="command-results">
            {(
              [
                ["property", "Property", "Add a building or home", Building2],
                [
                  "tenant",
                  "Tenant",
                  "Create a contact and rental history",
                  Users,
                ],
                ["lease", "Lease", "Connect a tenant with a unit", ScrollText],
                [
                  "ticket",
                  "Maintenance request",
                  "Track and assign a repair",
                  Wrench,
                ],
              ] as const
            ).map(([item, title, detail, Icon]) => (
              <button
                key={item}
                onClick={() => {
                  if (
                    item === "lease" &&
                    (!units.some(
                      (unit) =>
                        !unit.unavailable &&
                        properties.some(
                          (property) =>
                            property._id === unit.propertyId &&
                            !property.archived,
                        ),
                    ) ||
                      !tenants.some((tenant) => !tenant.archived))
                  ) {
                    go("/leases");
                    return;
                  }
                  if (
                    item === "ticket" &&
                    !properties.some((property) => !property.archived)
                  ) {
                    go("/maintenance");
                    return;
                  }
                  setOverlay(item);
                }}
              >
                <Icon size={18} />
                <span>
                  <strong>{title}</strong>
                  <small>{detail}</small>
                </span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {overlay === "help" && (
        <Modal
          title="Workspace guide"
          description="A simple path from a new property to a working rent ledger."
          onClose={close}
        >
          <ol className="help-steps">
            <li>Add a property and its rentable units.</li>
            <li>Add a tenant, then create a lease for their unit.</li>
            <li>Open the rent ledger and generate invoices for the month.</li>
            <li>
              Record payments as they arrive and track maintenance as needed.
            </li>
          </ol>
          <button className="btn btn-primary" onClick={() => go("/properties")}>
            Go to properties
          </button>
        </Modal>
      )}
      {overlay === "property" && (
        <PropertyForm
          onClose={close}
          onSaved={(id) => navigate("/properties/" + id)}
        />
      )}
      {overlay === "tenant" && <TenantForm onClose={close} />}
      {overlay === "lease" && <LeaseForm onClose={close} />}
      {overlay === "ticket" && <TicketForm onClose={close} />}
    </div>
  );
}

export default function App() {
  return (
    <>
      <AuthLoading>
        <Loading text="Opening Dwello…" />
      </AuthLoading>
      <Unauthenticated>
        <AuthPage />
      </Unauthenticated>
      <Authenticated>
        <Workspace />
      </Authenticated>
    </>
  );
}
