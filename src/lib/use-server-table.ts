"use client";
// One hook for a table whose rows come page by page from the server (Next and Previous buttons).
import { useEffect, useState } from "react";
import useSWR from "swr";
import { fetcher } from "./client";
import { useTableState } from "@/components/data-table";
import type { SortState } from "@/components/ui";

/** T is the answer of the list address, for example ApiData<typeof GET> from its route file. */
export function useServerTable<T extends { total?: number }>(
  id: string,
  path: string,
  filters: Record<string, string> = {},
  opts: { search?: boolean } = {},
) {
  const table = useTableState(id);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState>(null);
  const [q, setQ] = useState("");
  const [deb, setDeb] = useState("");
  // Wait a little while the person types. Go back to page 1 only when the words really change.
  useEffect(() => {
    if (q === deb) return;
    const t = setTimeout(() => {
      setDeb(q);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q, deb]);
  // A new filter starts again at page 1.
  const filterKey = JSON.stringify(filters);
  useEffect(() => setPage(1), [filterKey]);
  const params = new URLSearchParams({
    ...filters,
    ...(opts.search === false ? {} : { q: deb.trim() }),
    page: String(page),
    take: String(table.size),
    ...(sort ? { sort: sort.key, order: sort.dir } : {}),
  });
  const swr = useSWR<T>(`${path}?${params}`, fetcher, { keepPreviousData: true });
  return {
    ...swr,
    state: table,
    server: {
      total: swr.data?.total ?? 0,
      page,
      onPage: setPage,
      sort,
      onSort: (s: SortState) => {
        setSort(s);
        setPage(1);
      },
    },
    search: { value: q, onChange: setQ },
  };
}
