"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { many } from "@/lib/plural";

type Props = {
  branches: {
    id: string;
    name: string;
    lat: number | null;
    lng: number | null;
    active: boolean;
    city: { name: string };
  }[];
  routes: {
    from: { lat: number; lng: number; name: string };
    to: { lat: number; lng: number; name: string };
    count: number;
  }[];
};

/**
 * The label of a point on the map, as plain text. Leaflet reads a normal text as HTML: a branch named
 * "<img src=x onerror=...>" ran as code in the browser of everybody who opened the map, also the super admin.
 */
function label(text: string) {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}

// Map of branches and items on the way between cities.
export default function BranchMap({ branches, routes }: Props) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: import("leaflet").Map | null = null;
    let gone = false;
    // When the box changes size (side menu "Icons only", window size), tell the map, so it fills the whole box.
    const watch = new ResizeObserver(() => map?.invalidateSize());
    (async () => {
      const L = (await import("leaflet")).default;
      if (gone || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap",
      }).addTo(map);
      const pts: [number, number][] = [];
      for (const b of branches) {
        if (b.lat == null || b.lng == null) continue;
        pts.push([b.lat, b.lng]);
        L.circleMarker([b.lat, b.lng], {
          radius: 6,
          color: b.active ? "#2563eb" : "#94a3b8",
          fillOpacity: 0.9,
          weight: 2,
        })
          .addTo(map)
          .bindTooltip(label(`${b.name} (${b.city.name})${b.active ? "" : " — OFF"}`));
      }
      for (const r of routes) {
        L.polyline(
          [
            [r.from.lat, r.from.lng],
            [r.to.lat, r.to.lng],
          ],
          { color: "#f59e0b", weight: Math.min(2 + r.count / 3, 8), opacity: 0.8, dashArray: "6 6" },
        )
          .addTo(map)
          .bindTooltip(label(`${r.from.name} → ${r.to.name}: ${many(r.count, "item")} on the way`));
      }
      if (pts.length) map.fitBounds(pts, { padding: [30, 30] });
      else map.setView([9.0, 38.7], 5);
      watch.observe(el.current);
    })();
    return () => {
      gone = true;
      watch.disconnect();
      map?.remove();
    };
  }, [branches, routes]);
  return <div ref={el} className="relative z-0 isolate h-80 w-full overflow-hidden rounded-lg" />;
}
