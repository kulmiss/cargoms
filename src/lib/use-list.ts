"use client";
// Loads the rows of a list. While a new search or filter loads, the old rows stay on the screen.
import useSWR, { useSWRConfig, type SWRConfiguration } from "swr";
import { fetcher } from "./client";

/**
 * loading = the rows on the screen are still the old ones (show it, so nobody thinks they are the answer).
 * If the new rows cannot load, there are no rows: the list shows "This did not load" with a "Try again" button.
 */
export function useList<T>(key: string | null, opts?: SWRConfiguration<T>) {
  const { cache } = useSWRConfig();
  const { data, error, isLoading, isValidating, mutate } = useSWR<T>(key, fetcher, { ...opts, keepPreviousData: true });
  const failed = !!error && !!key && cache.get(key)?.data === undefined;
  return { data: failed ? undefined : data, error, loading: isLoading && !failed, isValidating, mutate };
}
