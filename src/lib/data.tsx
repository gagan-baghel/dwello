import { createContext, useContext } from "react";
import { useQuery_experimental } from "convex/react";
import type { FunctionReference, FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Loading } from "../components/ui";

export type Workspace = FunctionReturnType<typeof api.workspace.snapshot>;
const DataContext = createContext<(Workspace & { user: Doc<"users"> }) | null>(
  null,
);

export function useWorkspaceQuery<
  Query extends FunctionReference<"query", "public", Record<string, never>>,
>(query: Query): FunctionReturnType<Query> | undefined {
  const result = useQuery_experimental({ query, args: {} });
  if (result.status === "pending") return undefined;
  if (result.status === "success") return result.data;
  if (
    result.error instanceof ConvexError &&
    result.error.data?.code === "UNAUTHENTICATED"
  ) {
    // Revocation can reach queries before Convex Auth clears the client session.
    return undefined;
  }
  throw result.error;
}

export function DataProvider({
  user,
  children,
}: {
  user: Doc<"users">;
  children: React.ReactNode;
}) {
  const data = useWorkspaceQuery(api.workspace.snapshot);
  if (!data) return <Loading text="Getting your workspace ready…" />;
  return (
    <DataContext.Provider value={{ ...data, user }}>
      {children}
    </DataContext.Provider>
  );
}
export function useData() {
  const data = useContext(DataContext);
  if (!data) throw new Error("Workspace is unavailable.");
  return data;
}
