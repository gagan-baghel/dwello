import { StrictMode, Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ConvexReactClient } from "convex/react";
import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { Toaster } from "sonner";
import { api } from "../convex/_generated/api";
import App from "./App";
import "./styles.css";

class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <div className="loading">
          <h1>Let’s try that again.</h1>
          <p>We couldn’t load your workspace. Your saved records are safe.</p>
          <button
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Reload workspace
          </button>
        </div>
      );
    return this.props.children;
  }
}
const url = import.meta.env.VITE_CONVEX_URL;
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      {url ? (
        <ConvexAuthProvider
          client={new ConvexReactClient(url)}
          api={{
            refreshSession: api.auth.refreshSession,
            signOut: api.auth.signOut,
            isAuthenticated: api.auth.isAuthenticated,
          }}
        >
          <BrowserRouter>
            <App />
          </BrowserRouter>
          <Toaster position="bottom-right" richColors closeButton />
        </ConvexAuthProvider>
      ) : (
        <div className="loading">
          <h1>Connect your workspace</h1>
          <p>
            Run <code>npx convex dev</code> to configure VITE_CONVEX_URL, then
            restart the frontend.
          </p>
        </div>
      )}
    </ErrorBoundary>
  </StrictMode>,
);
