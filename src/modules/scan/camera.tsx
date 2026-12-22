"use client";
// The phone camera that reads QR stickers. Used on the Scan page and on the Pick up page.
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui";

export function CameraScanner({ onCode }: { onCode: (t: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  useEffect(() => {
    let stop = () => {};
    let cancelled = false;
    (async () => {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video.current!,
          (res) => {
            if (res) cb.current(res.getText());
          },
        );
        if (cancelled) controls.stop();
        stop = () => controls.stop();
      } catch (e) {
        setErr(
          (e as { name?: string } | null)?.name === "NotAllowedError"
            ? "The camera is blocked. Please allow the camera for this website, then try again."
            : "We could not open the camera. Use a USB scanner, or type the box code.",
        );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, []);
  return (
    <div className="mt-3">
      {err ? (
        <Alert kind="danger">{err}</Alert>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-black">
          <video ref={video} className="mx-auto max-h-[50vh] w-full object-cover" muted playsInline />
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="h-48 w-48 rounded-xl border-4 border-white/80" />
          </div>
        </div>
      )}
    </div>
  );
}
