"use client";

import "leaflet/dist/leaflet.css";
import type { Map as LeafletMap, Marker } from "leaflet";
import { useEffect, useRef } from "react";

export interface Point {
  latitude: number;
  longitude: number;
}

/** Centre of Vietnam when the page has no point yet. */
const DEFAULT_CENTER: [number, number] = [16.05, 106.2];
const round = (value: number) => Number(value.toFixed(6));

/**
 * The map position of a landing page: click or drag the pin (Leaflet + OpenStreetMap
 * tiles, no key, no geocoding). Visitors see the point on a Google Maps embed.
 */
export function PointPicker({ point, onChange }: { point: Point | null; onChange: (point: Point) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const moveMarker = useRef<((lat: number, lng: number) => void) | null>(null);
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  }, [onChange]);
  const initial = useRef(point);

  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !box.current || map.current) return;
      const start = initial.current;
      const m = L.map(box.current, { scrollWheelZoom: false }).setView(
        start ? [start.latitude, start.longitude] : DEFAULT_CENTER,
        start ? 16 : 5,
      );
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      const icon = L.divIcon({ className: "rounded-full border-2 border-surface bg-action shadow-pop", iconSize: [22, 22] });
      moveMarker.current = (lat, lng) => {
        if (marker.current) {
          marker.current.setLatLng([lat, lng]);
          return;
        }
        const pin = L.marker([lat, lng], { draggable: true, icon }).addTo(m);
        pin.on("dragend", () => {
          const at = pin.getLatLng();
          changed.current({ latitude: round(at.lat), longitude: round(at.lng) });
        });
        marker.current = pin;
      };
      if (start) moveMarker.current(start.latitude, start.longitude);
      m.on("click", (event) => {
        moveMarker.current?.(event.latlng.lat, event.latlng.lng);
        changed.current({ latitude: round(event.latlng.lat), longitude: round(event.latlng.lng) });
      });
      map.current = m;
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  // A point read from a pasted Google Maps link moves the pin and the view.
  useEffect(() => {
    if (!point || !map.current) return;
    const at = marker.current?.getLatLng();
    if (at && round(at.lat) === point.latitude && round(at.lng) === point.longitude) return;
    moveMarker.current?.(point.latitude, point.longitude);
    map.current.setView([point.latitude, point.longitude], 16);
  }, [point]);

  return <div ref={box} className="isolate z-0 aspect-[16/9] w-full overflow-hidden rounded-md border border-border" />;
}
