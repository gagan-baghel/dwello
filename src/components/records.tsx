import { useSearchParams } from "react-router-dom";
import { useState, type ReactNode } from "react";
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

const rowsPerPage = 25;

export function RecordsTable<Row>({
  headers,
  rows,
  renderRow,
  empty,
  description,
}: {
  headers: string[];
  rows: Row[];
  renderRow: (row: Row, index: number) => ReactNode;
  empty: string;
  description: string;
}) {
  const [requestedPage, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
  const page = Math.min(requestedPage, pages);
  const start = (page - 1) * rowsPerPage;
  const end = Math.min(start + rowsPerPage, rows.length);
  return (
    <div className="panel">
      {rows.length ? (
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Records table"
        >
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
            <tbody>
              {rows
                .slice(start, end)
                .map((row, index) => renderRow(row, start + index))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title={empty} description={description} />
      )}
      {pages > 1 && (
        <nav className="table-pagination" aria-label="Record pages">
          <span aria-live="polite">
            Showing {start + 1}–{end} of {rows.length}
          </span>
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous page
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={page === pages}
              onClick={() => setPage(page + 1)}
            >
              Next page
            </button>
          </div>
        </nav>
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
