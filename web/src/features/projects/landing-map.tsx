"use client";

import { MapPinned, Navigation } from "lucide-react";
import { useEffect, useState } from "react";
import { directionsHref, mapEmbedSrc } from "./landing-format";

/**
 * Map of the page's point: a placeholder until the visitor asks for it, then the Google
 * Maps embed (no script, no cost). Without a key only the directions link is shown.
 */
export function LandingMap({ latitude, longitude, title, embedKey }: { latitude: number; longitude: number; title: string; embedKey: string | null }) {
  const [shown, setShown] = useState(false);
  const directions = (
    <a
      href={directionsHref(latitude, longitude)}
      target="_blank"
      rel="noopener nofollow"
      className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft"
    >
      <Navigation size={18} aria-hidden="true" />
      Chỉ đường
    </a>
  );
  if (!embedKey) return <div className="flex flex-wrap gap-2">{directions}</div>;
  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-[16/9] overflow-hidden rounded-md border border-border bg-surface-muted">
        {shown ? (
          <iframe
            src={mapEmbedSrc(embedKey, latitude, longitude)}
            title={`Bản đồ vị trí ${title}`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 size-full border-0"
          />
        ) : (
          <button
            type="button"
            onClick={() => setShown(true)}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-action-hover"
          >
            <MapPinned size={40} strokeWidth={1.5} aria-hidden="true" />
            <span className="font-medium underline">Xem bản đồ</span>
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">{directions}</div>
    </div>
  );
}

/** Counts one view after the page has loaded (bots that do not run scripts are not counted). */
export function ViewBeacon({ kind, publicId }: { kind: string; publicId: number }) {
  useEffect(() => {
    void fetch(`/api/landing/${kind}/${publicId}/views`, { method: "POST", keepalive: true }).catch(() => null);
  }, [kind, publicId]);
  return null;
}
