"use client";
import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";
import { Button, useToast } from "@/components/ui";

/**
 * auto = "Save and print" was pressed: the print window opens by itself.
 *
 * Prints the receipt and the stickers with one press. The print window opens on this page: no new tab to close.
 * The page to print is loaded in a hidden frame. On phones and tablets a hidden frame does not print well
 * (some print the page behind it), so there a new tab opens and prints by itself.
 */
export function PrintAll({
  id,
  size = "lg",
  className,
  auto,
}: {
  id: string;
  size?: "sm" | "lg";
  className?: string;
  auto?: boolean;
}) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => () => frame.current?.remove(), []);

  const print = () => {
    if (window.matchMedia("(pointer: coarse)").matches) {
      window.open(`/print/${id}?doc=all&go=1`, "_blank", "noopener");
      return;
    }
    setBusy(true);
    frame.current?.remove();
    const f = document.createElement("iframe");
    frame.current = f;
    f.title = "Print";
    f.setAttribute("aria-hidden", "true");
    // Outside the screen, not "display: none" (Firefox and Safari print nothing then).
    f.style.cssText = "position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0";
    f.onload = () => {
      setBusy(false);
      const w = f.contentWindow;
      // Logged out, or printing was just turned off: then the frame has no page to print.
      if (!w || !f.contentDocument?.querySelector(".print-area")) {
        toast.error("The page to print could not open. Please try again.");
        return;
      }
      w.focus();
      w.print();
    };
    f.src = `/print/${id}?doc=all`;
    document.body.appendChild(f);
  };
  // One time only. The button stays, for when the paper was empty or the browser stopped it.
  const started = useRef(false);
  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    print();
  }, [auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Button size={size} className={className} loading={busy} onClick={print} icon={<Printer className="h-5 w-5" />}>
      Print receipt and stickers
    </Button>
  );
}
