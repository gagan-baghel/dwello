import { useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useMutation } from "convex/react";
import { Building2, LockKeyhole, LogOut, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Avatar, Field, PageHeading, SectionHeader } from "../components/ui";
import { useData } from "../lib/data";
import { errorText } from "../lib/utils";

export function Settings() {
  const { user, units, leases, invoices, tickets } = useData();
  const { signOut } = useAuthActions();
  const update = useMutation(api.users.update);
  const changePassword = useMutation(api.auth.changePassword);
  const [busy, setBusy] = useState(false);
  const [changing, setChanging] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const currencyLocked = Boolean(
    units.length ||
    leases.length ||
    invoices.length ||
    tickets.some((ticket) => ticket.cost > 0),
  );
  return (
    <>
      <PageHeading
        eyebrow="PREFERENCES"
        title="Settings"
        description="Manage your workspace and account."
      />
      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="settings-identity">
            <span className="workspace-icon">
              <Building2 size={21} />
            </span>
            <SectionHeader
              title="Workspace details"
              subtitle="Update the information shown across your workspace."
            />
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const f = new FormData(e.currentTarget);
              try {
                await update({
                  name: String(f.get("name")),
                  company: String(f.get("company")),
                  email: String(f.get("email")),
                  currency: (f.get("currency") ?? user.currency ?? "USD") as
                    "USD" | "INR" | "GBP" | "EUR",
                });
                toast.success("Workspace settings saved");
              } catch (error) {
                toast.error(errorText(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Your name">
              <input
                name="name"
                defaultValue={user.name}
                required
                maxLength={160}
              />
            </Field>
            <Field label="Workspace name">
              <input
                name="company"
                defaultValue={user.company}
                required
                maxLength={160}
              />
            </Field>
            <Field label="Contact email">
              <input
                name="email"
                type="email"
                defaultValue={user.email}
                placeholder="you@example.com"
                maxLength={254}
              />
            </Field>
            <Field
              label="Currency"
              hint={
                currencyLocked
                  ? "Currency is locked once units or financial records exist."
                  : undefined
              }
            >
              <select
                name="currency"
                defaultValue={user.currency ?? "USD"}
                disabled={currencyLocked}
              >
                <option value="USD">US Dollar (USD)</option>
                <option value="INR">Indian Rupee (INR)</option>
                <option value="GBP">British Pound (GBP)</option>
                <option value="EUR">Euro (EUR)</option>
              </select>
            </Field>
            <button className="btn btn-primary" disabled={busy}>
              <Save size={16} />
              {busy ? "Saving…" : "Save settings"}
            </button>
          </form>
        </section>
        <div className="settings-stack">
          <section className="panel settings-panel">
            <div className="settings-identity">
              <Avatar name={user.name ?? "Manager"} />
              <SectionHeader
                title={user.name ?? "Your account"}
                subtitle={
                  user.isDemo ? "Private demo account" : "Property manager"
                }
              />
            </div>
            {user.isDemo && (
              <p className="form-callout">
                This demo is tied to your current browser session. Create an
                account to keep access to a new workspace after signing out.
              </p>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => {
                void signOut().catch((error) => toast.error(errorText(error)));
              }}
            >
              <LogOut size={16} />
              Sign out
            </button>
          </section>
          {!user.isDemo && (
            <section className="panel settings-panel">
              <div className="settings-identity">
                <span className="workspace-icon">
                  <LockKeyhole size={19} />
                </span>
                <SectionHeader title="Change password" />
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = new FormData(form);
                  setChanging(true);
                  setPasswordError("");
                  try {
                    const result = await changePassword({
                      currentPassword: String(data.get("current")),
                      newPassword: String(data.get("new")),
                      signOutOtherSessions: true,
                    });
                    if (result.success) {
                      form.reset();
                      toast.success("Password changed");
                    } else
                      setPasswordError(
                        result.userError.error === "INVALID_CREDENTIALS"
                          ? "The current password is incorrect."
                          : "Choose a different password and try again.",
                      );
                  } catch (error) {
                    setPasswordError(errorText(error));
                  } finally {
                    setChanging(false);
                  }
                }}
              >
                <Field label="Current password">
                  <input
                    name="current"
                    type="password"
                    autoComplete="current-password"
                    maxLength={100}
                    required
                  />
                </Field>
                <Field label="New password">
                  <input
                    name="new"
                    type="password"
                    autoComplete="new-password"
                    maxLength={100}
                    minLength={12}
                    required
                  />
                </Field>
                {passwordError && (
                  <p className="form-error" role="alert">
                    {passwordError}
                  </p>
                )}
                <button className="btn btn-primary" disabled={changing}>
                  {changing ? "Updating…" : "Update password"}
                </button>
              </form>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
