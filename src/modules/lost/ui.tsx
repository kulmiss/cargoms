"use client";
import { useState } from "react";
import { api, errorText } from "@/lib/client";
import { useApp } from "@/components/app-context";
import { Alert, Badge, Button, Field, Modal, Textarea, useToast } from "@/components/ui";
import { isLost, LOST_STEPS } from "@/lib/lost";
import type { ApiData } from "@/lib/api-types";
import type { GET as ShipmentsOneGet } from "@/app/api/v1/shipments/[id]/route";
import type { POST as LostPost } from "@/app/api/v1/shipments/[id]/lost/route";

type Shipment = ApiData<typeof ShipmentsOneGet>["shipment"];

/** One box in the shipment window: "Lost" in red, and the button for a manager of the pickup branch. */
export function LostBox({ s, box, onDone }: { s: Shipment; box: Shipment["boxes"][number]; onDone: () => void }) {
  const { user, can } = useApp();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const lost = isLost(box);
  const may =
    can("shipments.cancel") &&
    (user.allBranches || user.branchId === s.destBranchId) &&
    LOST_STEPS.includes(s.status) &&
    !box.branchInAt;
  const last = s.boxes.every((b) => b.number === box.number || isLost(b));
  const save = async () => {
    if (!lost && note.trim().length < 3) return toast.error("Please write what the airline said.");
    setBusy(true);
    try {
      const r = await api<ApiData<typeof LostPost>>(`/shipments/${s.id}/lost`, {
        body: { box: box.number, lost: !lost, note },
      });
      toast.ok(
        r.ready
          ? "Saved. The other boxes are ready to pick up. The receiver gets a message."
          : r.goesBack
            ? `Saved. The other boxes go back. The new code is ${r.goesBack}.`
            : r.allLost
              ? "Saved. All boxes are lost, so the item is closed."
              : "Saved.",
      );
      setOpen(false);
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const code = `${s.code}-${box.number}`;
  return (
    <>
      {lost && <Badge color="red">Lost</Badge>}
      {may && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setOpen(true)}
          aria-label={`${lost ? "Not lost" : "Lost"}: ${code}`}
        >
          {lost ? "Not lost" : "Lost"}
        </Button>
      )}
      {open && (
        <Modal
          open
          onClose={() => setOpen(false)}
          title={lost ? `Is box ${code} not lost?` : `Is box ${code} lost?`}
          footer={
            <>
              <Button variant="secondary" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant={lost ? "primary" : "danger"} loading={busy} onClick={save}>
                {lost ? "Yes, it is not lost" : "Yes, it is lost"}
              </Button>
            </>
          }
        >
          {lost ? (
            <p className="text-sm">The item waits for this box again.</p>
          ) : (
            <div className="space-y-4">
              <Alert kind="warn">
                {last
                  ? "This is the last box of the item. The item is closed as cancelled. If it is paid, the refund (money back) waits for a yes or no."
                  : `Ask the airline first. ${
                      s.decision === "RETURN"
                        ? "The other boxes go back to the sender."
                        : "The receiver can pick up the other boxes."
                    } The money for the lost box waits for an answer.`}{" "}
                Please call the {s.decision === "RETURN" ? "sender" : "receiver"} and tell them.
              </Alert>
              <Field label="What did the airline say?">
                <Textarea data-field="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </Field>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
