"use client";
import { useEffect } from "react";
import { api, errorText } from "@/lib/client";
import { useAddress } from "@/lib/address";
import { useToast } from "@/components/ui";

/**
 * An alert opens the answer window at once: /requests?answer=<id> or /damage?answer=<id>.
 * The question is always asked from the server again (not from the memory of the browser), so an old alert never
 * opens a question that has an answer already.
 */
export function useAnswerLink<T extends { canDecide: boolean }, Row extends { status: string }>(
  path: string,
  rows: (data: T) => Row[],
  open: (row: Row) => void,
) {
  const toast = useToast();
  const [id, setId] = useAddress("answer", "");
  useEffect(() => {
    if (!id) return;
    let left = false; // the person went to another page, or pressed another alert
    api<T>(`${path}?id=${encodeURIComponent(id)}`)
      .then((data) => {
        if (left) return;
        setId(""); // a refresh or Back does not open it again
        const row = rows(data)[0];
        if (!row) toast.info("This question is not here any more.");
        else if (row.status !== "WAITING") toast.info("This question already has an answer.");
        else if (data.canDecide) open(row);
      })
      .catch((e) => {
        if (left) return;
        setId("");
        toast.error(errorText(e));
      });
    return () => {
      left = true;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
}
