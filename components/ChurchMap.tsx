"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { ChurchSummary } from "@/lib/summary";
import { foundText } from "@/lib/metrics";
import { STAGE_COLOR } from "@/lib/summary";

export default function ChurchMap({
  churches,
  selected,
  hovered,
  onSelect,
}: {
  churches: ChurchSummary[];
  selected?: string | null;
  hovered?: string | null;
  onSelect?: (slug: string) => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerRef = useRef<import("leaflet").LayerGroup | null>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      const map = L.map(el.current, { worldCopyJump: true }).setView([38.5, -96], 4);
      if (churches.length) map.fitBounds(L.latLngBounds(churches.map((c) => [c.lat, c.lng] as [number, number])), { maxZoom: 11, padding: [40, 40], animate: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      mapRef.current = map;
      layerRef.current = L.layerGroup().addTo(map);
      map.on("zoomend", () => drawRef.current(L));
      draw(L);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    (async () => {
      if (!mapRef.current) return;
      const L = (await import("leaflet")).default;
      draw(L);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [churches, selected, hovered]);

  // Zoom 12 is close enough to tell churches in one town apart.
  useEffect(() => {
    const c = churches.find((x) => x.slug === selected);
    const map = mapRef.current;
    if (c && map) map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 12), { duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const lit = (c: ChurchSummary) => c.slug === selected || c.slug === hovered;

  function draw(L: typeof import("leaflet")) {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    // Pins that would cover each other at this zoom become one numbered pin; a tap zooms in on them.
    // Joining two pins makes a bigger one, so keep going until nothing overlaps.
    const spot = (members: ChurchSummary[]) => {
      const box = L.latLngBounds(members.map((m) => [m.lat, m.lng] as [number, number]));
      return { members, at: map.project(box.getCenter()), r: members.length > 1 ? 16 : 9 };
    };
    const groups = churches.map((c) => spot([c]));
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++)
        if (groups[i].at.distanceTo(groups[j].at) < groups[i].r + groups[j].r) {
          groups[i] = spot([...groups[i].members, ...groups[j].members]);
          groups.splice(j, 1);
          i = -1;
          break;
        }
    for (const { members } of groups) {
      const c = members[0];
      if (members.length > 1 && map.getZoom() < 16) {
        const box = L.latLngBounds(members.map((m) => [m.lat, m.lng] as [number, number]));
        L.marker(box.getCenter(), {
          icon: L.divIcon({ className: members.some(lit) ? "pin-group lit" : "pin-group", html: String(members.length), iconSize: [32, 32] }),
          title: `${members.length} churches: zoom in`,
        })
          .on("click", () => map.fitBounds(box, { maxZoom: 16, padding: [40, 40] }))
          .addTo(layer);
        continue;
      }
      for (const c of members) pin(L, layer, c);
    }
  }

  function pin(L: typeof import("leaflet"), layer: import("leaflet").LayerGroup, c: ChurchSummary) {
    const m = L.circleMarker([c.lat, c.lng], {
      radius: lit(c) ? 11 : 8,
      color: "#fff",
      weight: 2,
      fillColor: STAGE_COLOR[c.stage],
      fillOpacity: 0.95,
    });
    m.bindTooltip(`${c.name} · ${c.completeness}% looked into · ${foundText(c.figures_found, c.figures_total)}`);
    m.on("click", () => onSelect?.(c.slug));
    m.addTo(layer);
  }

  return <div ref={el} style={{ position: "absolute", inset: 0 }} aria-label="Map of churches" />;
}
