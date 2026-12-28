"use client";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Monitor, Smartphone } from "lucide-react";
import type { FromPreview, ToPreview } from "@/app/website-preview/preview-link";

const SCREENS = {
  computer: { label: "Computer", icon: Monitor, width: 1280 },
  phone: { label: "Phone", icon: Smartphone, width: 390 },
};

/** The landing page with the changes that are not published yet, small enough to fit next to the boxes. */
export function Preview({
  part,
  places,
  saves,
  onPress,
}: {
  part: string | null;
  /** The parts that show, in their order. When it changes (a part was moved, or it is new on the page), the preview goes to the open part again. */
  places: string;
  /** Goes up after each save: then the preview loads the new texts. */
  saves: number;
  onPress: (part: string) => void;
}) {
  const [screen, setScreen] = useState<keyof typeof SCREENS>(() => (window.innerWidth < 640 ? "phone" : "computer"));
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const tell = (m: ToPreview) => frame.current?.contentWindow?.postMessage(m, location.origin);

  const shown = useRef(places);
  const now = useRef({ part, places });
  useEffect(() => {
    now.current = { part, places };
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new ResizeObserver(() => setRoom({ width: el.clientWidth, height: el.clientHeight }));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    if (!saves) return;
    const { part, places } = now.current;
    tell({ refresh: true, part: places !== shown.current && part ? part : undefined });
    shown.current = places;
  }, [saves]);
  const seen = room.width > 0;
  useEffect(() => {
    if (part && seen) tell({ part });
  }, [part, screen, seen]);
  useEffect(() => {
    const message = (e: MessageEvent<FromPreview>) => {
      if (e.origin === location.origin && e.source === frame.current?.contentWindow) onPress(e.data.pressed);
    };
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, [onPress]);

  const { width } = SCREENS[screen];
  const scale = Math.min(1, room.width / width);
  return (
    <section aria-label="Preview" className="card flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
        <p className="text-sm text-slate-500">Press a part of the page to change it.</p>
        <div className="flex gap-1" role="group" aria-label="Screen">
          {Object.entries(SCREENS).map(([key, s]) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === screen}
              onClick={() => setScreen(key as keyof typeof SCREENS)}
              className={clsx(
                "flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium",
                key === screen ? "bg-brand text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800",
              )}
            >
              <s.icon className="h-4 w-4" /> {s.label}
            </button>
          ))}
        </div>
      </div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-slate-200 dark:bg-slate-800">
        <iframe
          ref={frame}
          src="/website-preview"
          title="Preview of the landing page"
          onLoad={() => part && tell({ part })}
          tabIndex={-1}
          className="absolute top-0 origin-top-left border-0 bg-white"
          style={{
            width,
            height: scale ? room.height / scale : 0,
            left: Math.max(0, (room.width - width * scale) / 2),
            transform: `scale(${scale})`,
          }}
        />
      </div>
    </section>
  );
}
