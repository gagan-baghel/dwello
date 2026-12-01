import { useEffect, useState } from "react";
import { useAuthActions } from "@convex-dev/auth/react";
import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { useMutation } from "convex/react";
import {
  BriefcaseBusiness,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { FunctionArgs } from "convex/server";
import { api } from "../../convex/_generated/api";
import { Logo, Field } from "../components/ui";
import { errorText } from "../lib/utils";

type Setup = FunctionArgs<typeof api.seed.initialize>;
type DemoRole = NonNullable<Setup["demoRole"]>;
const demos = [
  { role: "tenant", label: "Tenant", icon: KeyRound },
  { role: "owner", label: "Owner", icon: Building2 },
  { role: "broker", label: "Broker", icon: BriefcaseBusiness },
] as const;

function authError(code: string) {
  const messages: Record<string, string> = {
    USERNAME_TAKEN: "That username is already in use. Try signing in.",
    INVALID_CREDENTIALS: "Incorrect username or password.",
    USER_NOT_FOUND: "Incorrect username or password.",
    PASSWORD_TOO_SHORT: "Use a password with at least 12 characters.",
    PASSWORD_TOO_COMMON: "Choose a less common password.",
    RATE_LIMITED: "Too many attempts. Please wait a moment and try again.",
    USERNAME_HAS_INVALID_CHARACTERS:
      "Use letters, numbers, or underscores in your username.",
    USERNAME_TOO_SHORT: "Choose a username with at least 3 characters.",
  };
  return (
    messages[code] ??
    "We couldn't sign you in. Check your details and try again."
  );
}
export function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);
  const [demo, setDemo] = useState<DemoRole | null>(null);
  const navigate = useNavigate();
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(
    api.auth,
  );
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(
    api.auth,
  );
  const pending = signingIn || signingUp || demo;
  async function enterDemo(demoRole: DemoRole) {
    setError("");
    setDemo(demoRole);
    try {
      sessionStorage.setItem(
        "dwello-onboarding",
        JSON.stringify({
          name: "Alex Morgan",
          company: "Evergreen Properties",
          demo: true,
          demoRole,
        } satisfies Setup),
      );
      navigate("/", { replace: true });
      const token = crypto.randomUUID().replaceAll("-", "");
      const result = await signUp({
        username: `demo_${token.slice(0, 20)}`,
        password: `${crypto.randomUUID()}Aa9!`,
      });
      if (result.status !== "complete") {
        sessionStorage.removeItem("dwello-onboarding");
        setError(
          result.userError.error === "OTHER_ERROR"
            ? errorText(result.userError.cause)
            : authError(result.userError.error),
        );
      }
    } catch (e) {
      sessionStorage.removeItem("dwello-onboarding");
      setError(errorText(e));
    } finally {
      setDemo(null);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-story">
        <Logo />
        <div className="auth-story-content">
          <h1>
            Property management, <em>in one place.</em>
          </h1>
          <p>
            Manage your properties and leases, see who's paid rent, and track
            repairs from start to finish.
          </p>
        </div>
        <div className="auth-photo">
          <img
            src="/images/willow.jpg"
            alt="Modern residential property with a pool"
          />
        </div>
      </section>
      <section className="auth-form-side">
        <div className="auth-mobile-brand">
          <Logo />
        </div>
        <div className="auth-form-wrap">
          <span className="eyebrow">YOUR PROPERTY WORKSPACE</span>
          <h2>
            {mode === "signin" ? "Welcome home." : "A fresh start, together."}
          </h2>
          <p>
            {mode === "signin"
              ? "Sign in and pick up right where you left off."
              : "Create your account. Bring your portfolio into focus."}
          </p>
          <fieldset className="demo-roles" disabled={Boolean(pending)}>
            <legend>Test login</legend>
            <p>No credentials needed</p>
            <div>
              {demos.map(({ role, label, icon: Icon }) => (
                <button
                  key={role}
                  type="button"
                  className="btn demo-btn"
                  aria-label={`Log in as ${label}`}
                  aria-busy={demo === role}
                  onClick={() => void enterDemo(role)}
                >
                  {demo === role ? (
                    <Loader2 size={18} className="spin" />
                  ) : (
                    <Icon size={18} />
                  )}
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="divider">
            <span>
              or {mode === "signin" ? "sign in to" : "create"} your workspace
            </span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (pending) return;
              setError("");
              const data = new FormData(e.currentTarget);
              if (mode === "signup")
                sessionStorage.setItem(
                  "dwello-onboarding",
                  JSON.stringify({
                    name: String(data.get("name")),
                    company: String(data.get("company")),
                    demo: false,
                  }),
                );
              else sessionStorage.removeItem("dwello-onboarding");
              const credentials = {
                username: String(data.get("username")).trim().toLowerCase(),
                password: String(data.get("password")),
              };
              const result = await (mode === "signin"
                ? signIn(credentials)
                : signUp(credentials));
              if (result.status !== "complete") {
                sessionStorage.removeItem("dwello-onboarding");
                setError(
                  result.userError.error === "OTHER_ERROR"
                    ? errorText(result.userError.cause)
                    : authError(result.userError.error),
                );
              }
            }}
          >
            {mode === "signup" && (
              <>
                <Field label="Your name">
                  <input
                    name="name"
                    autoComplete="name"
                    placeholder="Alex Morgan"
                    required
                    pattern={".*\\S.*"}
                    maxLength={160}
                  />
                </Field>
                <Field label="Workspace name">
                  <input
                    name="company"
                    autoComplete="organization"
                    placeholder="Evergreen Properties"
                    required
                    pattern={".*\\S.*"}
                    maxLength={160}
                  />
                </Field>
              </>
            )}
            <Field label="Username">
              <input
                name="username"
                autoComplete="username"
                placeholder="Your username"
                required
                minLength={3}
                maxLength={40}
                pattern="[A-Za-z0-9_]+"
              />
            </Field>
            <Field
              label="Password"
              hint={
                mode === "signup"
                  ? "At least 12 characters. Choose something unique."
                  : undefined
              }
            >
              <span className="password-field">
                <input
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  placeholder="Enter your password"
                  required
                  minLength={mode === "signup" ? 12 : 1}
                  maxLength={100}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={show ? "Hide password" : "Show password"}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </Field>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              disabled={Boolean(pending)}
              className="btn btn-primary auth-submit"
              type="submit"
            >
              {signingIn || (signingUp && !demo) ? (
                <Loader2 className="spin" size={18} />
              ) : null}
              {mode === "signin"
                ? "Sign in to Dwello"
                : "Create your workspace"}
            </button>
          </form>
          <p className="auth-switch">
            {mode === "signin"
              ? "New around here?"
              : "Already have a workspace?"}{" "}
            <button
              disabled={Boolean(pending)}
              onClick={() => {
                setMode(mode === "signin" ? "signup" : "signin");
                setError("");
              }}
            >
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="auth-note">
            Test login opens a private workspace with sample data. Changes you
            make there stay in that workspace.
          </p>
        </div>
        <footer>
          <span>© {new Date().getFullYear()} Dwello</span>
        </footer>
      </section>
    </main>
  );
}

export function Onboarding() {
  const initialize = useMutation(api.seed.initialize);
  const { signOut } = useAuthActions();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending] = useState(() => {
    try {
      return JSON.parse(
        sessionStorage.getItem("dwello-onboarding") ?? "null",
      ) as Setup | null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (!pending) return;
    initialize(pending)
      .then(() => sessionStorage.removeItem("dwello-onboarding"))
      .catch((e) => setError(errorText(e)));
  }, [initialize, pending, attempt]);
  if (pending && (!error || pending.demo))
    return (
      <div className="loading">
        <Logo />
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="btn btn-primary"
              onClick={() => {
                setError("");
                setAttempt(attempt + 1);
              }}
            >
              Retry setup
            </button>
            <button
              className="btn"
              onClick={() => {
                void signOut()
                  .then(() => sessionStorage.removeItem("dwello-onboarding"))
                  .catch((e) => setError(errorText(e)));
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <Loader2 className="spin" />
            <p>
              {pending.demo
                ? "Preparing your private demo workspace…"
                : "Setting up your workspace…"}
            </p>
          </>
        )}
      </div>
    );
  return (
    <div className="onboarding">
      <Logo />
      <h1>Make yourself at home.</h1>
      <p>Give your workspace a name to get started.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const f = new FormData(e.currentTarget);
          try {
            await initialize({
              name: String(f.get("name")),
              company: String(f.get("company")),
              demo: f.get("demo") === "on",
            });
            sessionStorage.removeItem("dwello-onboarding");
          } catch (e) {
            setError(errorText(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Your name">
          <input
            name="name"
            required
            maxLength={160}
            pattern={".*\\S.*"}
            defaultValue={pending?.name}
          />
        </Field>
        <Field label="Workspace name">
          <input
            name="company"
            required
            maxLength={160}
            pattern={".*\\S.*"}
            defaultValue={pending?.company}
          />
        </Field>
        <label className="checkbox">
          <input type="checkbox" name="demo" /> Start with an example portfolio
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button disabled={busy} className="btn btn-primary">
          Create workspace
        </button>
      </form>
    </div>
  );
}
