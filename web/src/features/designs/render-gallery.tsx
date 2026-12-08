"use client";

import { ExternalLink, Plus, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { Schemas } from "@/lib/api/client";
import { formatDate, formatPrice } from "@/lib/format/price";
import { goHref } from "./design-format";

type Render = Schemas["RenderDto"];
type Product = Schemas["ProductCardDto"];

/**
 * Renders of a design with their furniture points (UC-DESIGN-02, UC-AFF-04). Points are
 * stored as fractions of the image, so they stay in place at any size.
 */
export function RenderGallery({ renders, title }: { renders: Render[]; title: string }) {
  const [index, setIndex] = useState(0);
  const [activeSpot, setActiveSpot] = useState<string | null>(null);
  const render = renders[index];
  if (!render) return null;
  const spot = render.hotspots.find((h) => h.id === activeSpot);

  return (
    <div className="flex flex-col gap-3">
      {/* The frame takes the render's own proportions (as in the editor), so points stay on their furniture. */}
      <div
        className="relative overflow-hidden rounded-md bg-action-soft"
        style={{ aspectRatio: render.width && render.height ? `${render.width} / ${render.height}` : "16 / 10" }}
      >
        <Image
          src={render.url}
          alt={render.title ? `${title}: ${render.title}` : title}
          fill
          priority={index === 0}
          sizes="(min-width: 1240px) 820px, 100vw"
          className="object-cover"
        />
        {render.hotspots.map((hotspot, n) => (
          <button
            key={hotspot.id}
            type="button"
            onClick={() => setActiveSpot(activeSpot === hotspot.id ? null : hotspot.id)}
            aria-label={`Nội thất ${n + 1}: ${hotspot.label ?? hotspot.product.name}`}
            aria-expanded={activeSpot === hotspot.id}
            style={{ left: `${hotspot.x * 100}%`, top: `${hotspot.y * 100}%` }}
            className={`absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-surface shadow-pop ${
              activeSpot === hotspot.id ? "bg-brand text-surface" : "bg-action text-surface hover:bg-action-hover"
            }`}
          >
            <Plus size={18} aria-hidden="true" />
          </button>
        ))}
        {spot ? (
          <ProductPopover
            product={spot.product}
            label={spot.label}
            onClose={() => setActiveSpot(null)}
            // Open beside the point, on the side with room.
            style={{
              left: spot.x > 0.55 ? undefined : `calc(${spot.x * 100}% + 24px)`,
              right: spot.x > 0.55 ? `calc(${(1 - spot.x) * 100}% + 24px)` : undefined,
              top: spot.y > 0.6 ? undefined : `max(12px, calc(${spot.y * 100}% - 40px))`,
              bottom: spot.y > 0.6 ? `calc(${(1 - spot.y) * 100}% - 20px)` : undefined,
            }}
          />
        ) : null}
        {render.hotspots.length > 0 && !spot ? (
          <span className="absolute bottom-3 left-3 rounded-full bg-surface px-3 py-1.5 text-caption font-medium text-text-secondary">
            Bấm dấu + để xem nội thất
          </span>
        ) : null}
      </div>
      {renders.length > 1 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {renders.map((item, n) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  setIndex(n);
                  setActiveSpot(null);
                }}
                aria-label={`Xem ảnh ${n + 1}${item.title ? `: ${item.title}` : ""}`}
                aria-current={n === index}
                className={`relative block aspect-[4/3] w-full overflow-hidden rounded-sm border-2 ${
                  n === index ? "border-action" : "border-transparent hover:border-action-border"
                }`}
              >
                <Image src={item.url} alt="" fill sizes="140px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ProductPopover({
  product,
  label,
  onClose,
  style,
}: {
  product: Product;
  label: string | null;
  onClose: () => void;
  style: React.CSSProperties;
}) {
  const [primary, ...others] = [...product.links].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
  return (
    <div role="dialog" aria-label={product.name} style={style} className="absolute z-10 w-72 max-w-[calc(100%-24px)] rounded-md bg-surface p-4 shadow-pop">
      <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-2 top-2 rounded-sm p-1 text-text-muted hover:bg-surface-muted">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="flex gap-3 pr-6">
        <div className="relative size-18 shrink-0 overflow-hidden rounded-sm bg-surface-muted">
          {product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="72px" className="object-cover" /> : null}
        </div>
        <div className="min-w-0">
          <p className="font-medium leading-snug">{product.name}</p>
          {label ? <p className="text-sm text-text-muted">{label}</p> : null}
          {product.brand ? <p className="text-sm text-text-muted">{product.brand}</p> : null}
          {product.refPrice ? <p className="mt-1 font-bold text-price">{formatPrice(product.refPrice)}</p> : null}
        </div>
      </div>
      {primary ? (
        <div className="mt-3 flex flex-col gap-1.5">
          <a
            href={goHref(primary.id)}
            target="_blank"
            rel="sponsored nofollow noopener"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-action font-medium text-surface hover:bg-action-hover"
          >
            <ExternalLink size={18} aria-hidden="true" />
            Xem trên {primary.merchantLabel}
          </a>
          {others.map((link) => (
            <a
              key={link.id}
              href={goHref(link.id)}
              target="_blank"
              rel="sponsored nofollow noopener"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-sm border border-action-border font-medium text-action-hover hover:bg-action-soft"
            >
              <ExternalLink size={18} aria-hidden="true" />
              {link.merchantLabel}
            </a>
          ))}
        </div>
      ) : null}
      <p className="mt-2 text-caption text-text-muted">
        Liên kết tiếp thị.{product.priceCheckedAt ? ` Giá tham khảo, cập nhật ${formatDate(product.priceCheckedAt)}.` : ""}
      </p>
    </div>
  );
}
