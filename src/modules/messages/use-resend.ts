"use client";
import { useRef, useState } from "react";
import { api, errorText } from "@/lib/client";
import { useToast } from "@/components/ui";

/**
 * "Resend" for a message. A second press while it is sent does nothing: each message costs money.
 * Gives the function, and the id of the message that is sent now.
 */
export function useResend(onDone: () => void) {
  const toast = useToast();
  const [sending, setSending] = useState<string | null>(null);
  const busy = useRef(false); // changes at once. The screen changes a moment later, and that is too late for a double click.
  const resend = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    setSending(id);
    try {
      await api(`/messages/${id}/resend`, { method: "POST" });
      toast.ok("Message sent again.");
      onDone();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      busy.current = false;
      setSending(null);
    }
  };
  return [resend, sending] as const;
}
