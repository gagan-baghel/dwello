import { createContext, useContext } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Loading } from "../components/ui";

export type Workspace = FunctionReturnType<typeof api.workspace.snapshot>;
const DataContext = createContext<(Workspace & { user: Doc<"users"> }) | null>(
  null,
);
export function DataProvider({
  user,
  children,
}: {
  user: Doc<"users">;
  children: React.ReactNode;
}) {
  const data = useQuery(api.workspace.snapshot);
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
