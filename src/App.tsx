import { lazy, Suspense } from "react";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { Loading } from "./components/ui";
import { AuthPage } from "./pages/Auth";

const Workspace = lazy(() => import("./Workspace"));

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
        <Suspense fallback={<Loading text="Opening your workspace…" />}>
          <Workspace />
        </Suspense>
      </Authenticated>
    </>
  );
}
