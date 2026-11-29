import { useSearchParams } from "react-router-dom";
import type { ReactNode } from "react";
import { Empty, SearchInput } from "./ui";

export function useRecordSelection() {
  const [params, setParams] = useSearchParams();
  function setParam(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  }
  return {
    params,
    setParam,
    record: params.get("record"),
    select: (id: string) => setParam("record", id),
    close: () => setParam("record", ""),
  };
}

export function RecordsTable({
  headers,
  children,
  empty,
  description,
}: {
  headers: string[];
  children: ReactNode[];
  empty: string;
  description: string;
}) {
  return (
    <div className="panel">
      {children.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {headers.map((label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{children}</tbody>
          </table>
        </div>
      ) : (
        <Empty title={empty} description={description} />
      )}
    </div>
  );
}

export function RecordFilters({
  search,
  setSearch,
  placeholder,
  children,
}: {
  search: string;
  setSearch: (value: string) => void;
  placeholder: string;
  children?: ReactNode;
}) {
  return (
    <div className="toolbar">
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder={placeholder}
      />
      {children}
    </div>
  );
}

export function Details({ entries }: { entries: [string, ReactNode][] }) {
  return (
    <dl className="detail-list">
      {entries.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
