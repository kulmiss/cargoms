"use client";
// One hook for a table whose rows come page by page from the server (Next and Previous buttons).
// The search, the sort and the page are in the address. For filters, use useAddress in the page.
import { useEffect, useRef } from "react";
import { useAddress, useAddressPage, useAddressSearch } from "./address";
import { useList } from "./use-list";
import { useTableState } from "@/components/data-table";
import type { SortState } from "@/components/ui";

/** T is the answer of the list address, for example ApiData<typeof GET> from its route file. */
export function useServerTable<T extends { total?: number }>(
  id: string,
  path: string,
  filters: Record<string, string> = {},
) {
  const table = useTableState(id);
  const [page, setPage] = useAddressPage();
  const [sortKey, setSortKey] = useAddress("sort", "");
  const [order, setOrder] = useAddress("order", "asc", ["asc", "desc"]);
  const sort: SortState = sortKey ? { key: sortKey, dir: order } : null;
  // Wait a little while the person types. Go back to page 1 only when the words really change.
  const search = useAddressSearch("q", 250, () => setPage(1));
  // A new filter starts again at page 1.
  const filterKey = JSON.stringify(filters);
  const lastFilter = useRef(filterKey);
  useEffect(() => {
    if (lastFilter.current === filterKey) return;
    lastFilter.current = filterKey;
    setPage(1);
  }, [filterKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const params = new URLSearchParams({
    ...filters,
    q: search.ready.trim(),
    page: String(page),
    take: String(table.size),
    ...(sort ? { sort: sort.key, order: sort.dir } : {}),
  });
  const list = useList<T>(`${path}?${params}`);
  return {
    ...list,
    state: table,
    server: {
      total: list.data?.total ?? 0,
      page,
      loading: list.loading,
      onPage: setPage,
      sort,
      onSort: (s: SortState) => {
        setSortKey(s?.key ?? "");
        setOrder(s?.dir ?? "asc");
        setPage(1);
      },
    },
    search: { value: search.text, onChange: search.setText },
  };
}
