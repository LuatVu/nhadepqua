"use client";

import { Search, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatPrice } from "@/lib/format/price";

type Media = Schemas["EditMediaDto"];
type Product = Schemas["ProductCardDto"];

interface Pin {
  key: string;
  x: number;
  y: number;
  label: string;
  product: Product | null;
}

const clamp = (n: number) => Math.min(1, Math.max(0, Math.round(n * 10000) / 10000));
let nextKey = 0;
const newKey = () => `pin-${++nextKey}`;

/**
 * Furniture points on one render (UC-DESIGN-05, UC-AFF-02). Positions are fractions of the
 * image (0 to 1), so they stay in place at any display size. Saving replaces all points.
 */
export function HotspotEditor({ designId, media, backHref }: { designId: string; media: Media; backHref: string }) {
  const id = useId();
  const frame = useRef<HTMLDivElement>(null);
  const [pins, setPins] = useState<Pin[]>(() =>
    media.hotspots.map((h) => ({ key: newKey(), x: h.x, y: h.y, label: h.label ?? "", product: h.product })),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const current = pins.find((p) => p.key === selected) ?? null;

  // Product search, a moment after typing stops.
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(() => {
      setSearching(true);
      void bff
        .GET("/api/v1/furniture-products", { params: { query: { q: query.trim() || undefined, pageSize: 12 } } })
        .then((result) => setResults(result.data?.data ?? []))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, current]);

  function position(event: React.PointerEvent | React.MouseEvent) {
    const box = frame.current?.getBoundingClientRect();
    if (!box) return null;
    return { x: clamp((event.clientX - box.left) / box.width), y: clamp((event.clientY - box.top) / box.height) };
  }

  function update(key: string, change: Partial<Pin>) {
    setPins((list) => list.map((p) => (p.key === key ? { ...p, ...change } : p)));
    setMessage(null);
  }

  async function save() {
    const missing = pins.findIndex((p) => !p.product);
    if (missing >= 0) {
      setSelected(pins[missing]!.key);
      setMessage({ tone: "error", text: `Điểm ${missing + 1} chưa chọn sản phẩm.` });
      return;
    }
    setSaving(true);
    const result = await bff
      .PUT("/api/v1/me/designs/{id}/media/{mediaId}/hotspots", {
        params: { path: { id: designId, mediaId: media.id } },
        body: { hotspots: pins.map((p) => ({ x: p.x, y: p.y, productId: p.product!.id, label: p.label.trim() || null })) },
      })
      .catch(() => null);
    setSaving(false);
    setMessage(
      result?.data
        ? { tone: "success", text: "Đã lưu các điểm nội thất. Mẫu cần được duyệt lại trước khi hiển thị thay đổi." }
        : { tone: "error", text: errorMessage(result?.error) },
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <section className="flex flex-col gap-2">
        <div
          ref={frame}
          className="relative cursor-crosshair touch-none select-none overflow-hidden rounded-md bg-surface-muted"
          style={{ aspectRatio: media.width && media.height ? `${media.width} / ${media.height}` : "16 / 10" }}
          onClick={(event) => {
            if (event.target !== event.currentTarget && !(event.target instanceof HTMLImageElement)) return;
            const at = position(event);
            if (!at) return;
            const pin = { key: newKey(), ...at, label: "", product: null };
            setPins((list) => [...list, pin]);
            setSelected(pin.key);
            setQuery("");
          }}
          onPointerMove={(event) => {
            if (!dragging) return;
            const at = position(event);
            if (at) update(dragging, at);
          }}
          onPointerUp={() => setDragging(null)}
          onPointerLeave={() => setDragging(null)}
        >
          {media.url ? <Image src={media.url} alt={media.title ?? "Ảnh render"} fill sizes="900px" className="pointer-events-none object-contain" unoptimized /> : null}
          {pins.map((pin, index) => (
            <button
              key={pin.key}
              type="button"
              aria-label={`Điểm ${index + 1}${pin.product ? `: ${pin.product.name}` : ""}`}
              aria-pressed={pin.key === selected}
              onPointerDown={(event) => {
                event.stopPropagation();
                (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
                setDragging(pin.key);
                setSelected(pin.key);
              }}
              onClick={(event) => event.stopPropagation()}
              style={{ left: `${pin.x * 100}%`, top: `${pin.y * 100}%` }}
              className={`absolute flex size-9 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 border-surface font-bold text-surface shadow-pop ${
                pin.key === selected ? "bg-brand" : pin.product ? "bg-action" : "bg-danger"
              }`}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <p className="text-sm text-text-secondary">
          Bấm vào ảnh để thêm điểm, kéo điểm để chỉnh vị trí. Toạ độ lưu theo tỷ lệ ảnh nên không lệch khi ảnh co giãn.
        </p>
      </section>

      <aside className="flex flex-col gap-4">
        <div className="rounded-md border border-border bg-surface p-4">
          <h2 className="font-bold">Điểm trên ảnh ({pins.length})</h2>
          {pins.length === 0 ? <p className="mt-2 text-sm text-text-muted">Chưa có điểm nào.</p> : null}
          <ul className="mt-2 flex flex-col gap-1">
            {pins.map((pin, index) => (
              <li key={pin.key}>
                <button
                  type="button"
                  onClick={() => setSelected(pin.key)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-sm px-2 text-left ${pin.key === selected ? "bg-action-soft" : "hover:bg-surface-muted"}`}
                >
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-surface ${pin.product ? "bg-action" : "bg-danger"}`}>
                    {index + 1}
                  </span>
                  <span className="truncate">{pin.product?.name ?? "Chưa chọn sản phẩm"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {current ? (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
            <h2 className="font-bold">Điểm {pins.indexOf(current) + 1}: chọn sản phẩm</h2>
            {current.product ? (
              <p className="rounded-sm bg-action-soft p-2 text-sm">
                Đang chọn: <strong>{current.product.name}</strong>
              </p>
            ) : null}
            <Field label="Tìm trong danh mục nội thất" htmlFor={`${id}-q`}>
              <div className="relative">
                <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                <input id={`${id}-q`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ví dụ: sofa" className={`${inputClass} pl-9`} />
              </div>
            </Field>
            <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto" aria-busy={searching}>
              {results.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => update(current.key, { product })}
                    aria-pressed={current.product?.id === product.id}
                    className={`flex w-full items-center gap-3 rounded-sm border p-2 text-left ${
                      current.product?.id === product.id ? "border-action bg-action-soft" : "border-border hover:border-action"
                    }`}
                  >
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-sm bg-surface-muted">
                      {product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="48px" className="object-cover" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{product.name}</span>
                      <span className="text-sm text-text-muted">
                        {[product.brand, product.category.label, product.refPrice ? formatPrice(product.refPrice) : null].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {!searching && results.length === 0 ? <li className="text-sm text-text-muted">Không thấy sản phẩm phù hợp.</li> : null}
            </ul>
            <p className="text-sm text-text-muted">Không thấy sản phẩm? Quản trị viên thêm trong mục Sản phẩm nội thất.</p>
            <Field label="Ghi chú điểm (không bắt buộc)" htmlFor={`${id}-label`} hint="Ví dụ: Sofa phòng khách">
              <input id={`${id}-label`} value={current.label} maxLength={80} onChange={(e) => update(current.key, { label: e.target.value })} className={inputClass} />
            </Field>
            <button
              type="button"
              onClick={() => {
                setPins((list) => list.filter((p) => p.key !== current.key));
                setSelected(null);
              }}
              className={`${buttonSecondary} text-danger`}
            >
              <Trash2 size={18} aria-hidden="true" />
              Xoá điểm này
            </button>
          </div>
        ) : null}

        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <div className="flex gap-2">
          <Link href={backHref} className={`${buttonSecondary} flex-1`}>
            Về mẫu
          </Link>
          <button type="button" onClick={() => void save()} disabled={saving} className={`${buttonPrimary} flex-1`}>
            {saving ? "Đang lưu…" : "Lưu các điểm"}
          </button>
        </div>
      </aside>
    </div>
  );
}
