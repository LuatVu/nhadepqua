"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, inputClass } from "@/components/form";
import { bff } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { attempt, type CallResult } from "./reason-action";

type Item = Schemas["CatalogItemDto"];
type Kind = Schemas["CatalogItemListResponseDto"]["kind"];

/**
 * One catalog (UC-ADMIN-08, A13): add, rename, turn off, reorder, delete when unused.
 * Turned-off entries leave the forms but keep their page URLs; the API checks a new slug
 * against every existing listing URL.
 */
export function CatalogManager({ kind, items, hasSlug }: { kind: Kind; items: Item[]; hasSlug: boolean }) {
  const router = useRouter();
  const id = useId();
  const [labelText, setLabelText] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(call: () => Promise<CallResult>) {
    setBusy(true);
    setError(null);
    const failed = await attempt(call);
    setBusy(false);
    if (failed) setError(failed);
    else router.refresh();
    return !failed;
  }

  const path = (code: string) => ({ params: { path: { kind, code } } });
  const move = (index: number, by: -1 | 1) => {
    const codes = items.map((i) => i.code);
    const [moved] = codes.splice(index, 1);
    codes.splice(index + by, 0, moved!);
    void run(() => bff.PUT("/api/v1/admin/catalogs/{kind}/order", { params: { path: { kind } }, body: { codes } }));
  };

  return (
    <div className="flex flex-col gap-4">
      <form
        className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() =>
            bff.POST("/api/v1/admin/catalogs/{kind}", {
              params: { path: { kind } },
              body: { label: labelText.trim(), ...(hasSlug && slug.trim() ? { slug: slug.trim() } : {}) },
            }),
          ).then((ok) => {
            if (ok) {
              setLabelText("");
              setSlug("");
            }
          });
        }}
      >
        <Field label="Tên mới" htmlFor={`${id}-label`} required>
          <input id={`${id}-label`} value={labelText} onChange={(e) => setLabelText(e.target.value)} className={inputClass} />
        </Field>
        {hasSlug ? (
          <Field label="Slug (để trống: tạo từ tên)" htmlFor={`${id}-slug`} hint="Không đổi được sau khi tạo">
            <input id={`${id}-slug`} value={slug} onChange={(e) => setSlug(e.target.value)} className={inputClass} />
          </Field>
        ) : (
          <span />
        )}
        <button disabled={busy || labelText.trim().length === 0} className={buttonPrimary}>
          Thêm
        </button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}

      <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-surface">
        {items.map((item, index) => (
          <li key={item.code} className="flex flex-wrap items-center gap-3 px-4 py-2">
            <div className="flex flex-col">
              <button type="button" aria-label={`Đưa ${item.label} lên`} disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded-sm p-1 hover:bg-surface-muted disabled:opacity-30">
                <ArrowUp size={16} aria-hidden="true" />
              </button>
              <button type="button" aria-label={`Đưa ${item.label} xuống`} disabled={busy || index === items.length - 1} onClick={() => move(index, 1)} className="rounded-sm p-1 hover:bg-surface-muted disabled:opacity-30">
                <ArrowDown size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="min-w-0 flex-1">
              <input
                aria-label={`Tên của ${item.code}`}
                defaultValue={item.label}
                onBlur={(e) => {
                  const next = e.target.value.trim();
                  if (next && next !== item.label) void run(() => bff.PATCH("/api/v1/admin/catalogs/{kind}/{code}", { ...path(item.code), body: { label: next } }));
                }}
                className={`${inputClass} ${item.isActive ? "" : "text-text-muted"}`}
              />
              <p className="mt-1 text-caption text-text-secondary">
                {item.code}
                {item.path ? (
                  <>
                    {" · "}
                    <a href={item.path} target="_blank" rel="noopener" className="underline">
                      {item.path}
                    </a>
                  </>
                ) : null}
                {` · đang dùng: ${item.usage}`}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.isActive}
                disabled={busy}
                onChange={(e) => void run(() => bff.PATCH("/api/v1/admin/catalogs/{kind}/{code}", { ...path(item.code), body: { isActive: e.target.checked } }))}
                className="size-4"
              />
              Đang dùng
            </label>
            <button
              type="button"
              aria-label={`Xoá ${item.label}`}
              title={item.usage > 0 ? "Đang được dùng, chỉ tắt được" : "Xoá"}
              disabled={busy || item.usage > 0}
              onClick={() => {
                if (window.confirm(`Xoá "${item.label}"?`)) void run(() => bff.DELETE("/api/v1/admin/catalogs/{kind}/{code}", path(item.code)));
              }}
              className="rounded-sm p-2 text-danger hover:bg-danger-soft disabled:opacity-30"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
