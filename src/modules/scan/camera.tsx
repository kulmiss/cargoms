"use client";
// The phone camera that reads QR stickers. Used on the Scan page and on the Pick up page.
import { useEffect, useRef, useState } from "react";
import { Alert, clsx } from "@/components/ui";

export function CameraScanner({
  onCode,
  onLive,
  full,
}: {
  onCode: (t: string) => void;
  /** The camera is open and shows a picture. Not called when it is blocked or missing. */
  onLive?: () => void;
  /** Fill all the room that there is (the big camera on phones). */
  full?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;
  const live = useRef(onLive);
  live.current = onLive;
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
        else live.current?.();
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
    <div className={full ? "h-full" : "mt-3"}>
      {err ? (
        <Alert kind="danger">{err}</Alert>
      ) : (
        <div className={clsx("relative overflow-hidden rounded-lg bg-black", full && "h-full")}>
          <video
            ref={video}
            className={clsx("mx-auto w-full object-cover", full ? "h-full" : "max-h-[50vh]")}
            muted
            playsInline
          />
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="h-48 max-h-[80%] w-48 rounded-xl border-4 border-white/80" />
          </div>
        </div>
      )}
    </div>
  );
}
