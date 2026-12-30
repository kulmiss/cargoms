"use client";
// Supplies: send things to a branch.
import { useFormKey } from "@/lib/use-form-key";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { api, fetcher, errorText } from "@/lib/client";
import { Alert, Button, Field, Modal, Select, Skeleton, Textarea, useToast } from "@/components/ui";
import type { ApiData } from "@/lib/api-types";
import type { GET as BranchesGet } from "@/app/api/v1/branches/route";
import { type Line, useRefresh, linesText, LinesEditor, useActiveItems } from "@/modules/supplies/ui/shared";

export function GiveModal({
  start,
  onClose,
}: {
  start: { branchId?: string; askId?: string; lines?: Line[] };
  onClose: () => void;
}) {
  const { items, ready } = useActiveItems();
  const { data: br } = useSWR<ApiData<typeof BranchesGet>>("/branches", fetcher);
  const [branchId, setBranchId] = useState(start.branchId ?? "");
  const [typed, setLines] = useState<{ itemId: string; qty: string }[]>(
    start.lines?.map((l) => ({ itemId: l.itemId, qty: String(l.qty) })) ?? [],
  );
  // The branch asked for something that is not used any more. Before, the box showed another supply (the first one of
  // the list), and Send did not work.
  const gone = items.length ? (start.lines ?? []).filter((l) => !items.some((i) => i.id === l.itemId)) : [];
  const lines = typed.filter((l) => !gone.some((x) => x.itemId === l.itemId));
  const [note, setNote] = useState("");
  const once = useFormKey();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const mutate = useRefresh();
  useEffect(() => {
    if (!lines.length && items.length) setLines([{ itemId: items[0].id, qty: "" }]);
  }, [items, lines.length]);
  const save = async () => {
    setBusy(true);
    try {
      await api("/supplies/sends", {
        once,
        body: {
          branchId,
          askId: start.askId,
          note,
          lines: lines.filter((l) => Number(l.qty) > 0).map((l) => ({ itemId: l.itemId, qty: Number(l.qty) })),
        },
      });
      toast.ok("Sent. The branch count went up.");
      await mutate();
      onClose();
    } catch (e) {
      toast.error(errorText(e));
      void mutate(); // a coworker may have sent it already: show the list as it is now
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={start.askId ? "Send what the branch asked for" : "Send supplies to a branch"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={!branchId}>
            Send
          </Button>
        </>
      }
    >
      {!ready ? (
        <Skeleton rows={3} />
      ) : !items.length ? (
        <Alert kind="warn">The supply list is empty. Add supplies first (Supply list tab).</Alert>
      ) : (
        <div className="space-y-3">
          <Field label="To branch">
            <Select
              data-field="branchId"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              disabled={!!start.askId}
            >
              <option value="">— Pick branch —</option>
              {(br?.branches ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}, {b.city.name}
                </option>
              ))}
            </Select>
          </Field>
          {gone.length > 0 && (
            <Alert kind="warn">
              Not used any more, so it is not in this list: {linesText(gone)}. To send it, turn it on in the Supply list
              tab first.
            </Alert>
          )}
          <LinesEditor lines={lines} onChange={setLines} items={items} />
          <Field label="Note (optional)">
            <Textarea data-field="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <p className="text-xs text-slate-500">The branch count goes up at once.</p>
        </div>
      )}
    </Modal>
  );
}
