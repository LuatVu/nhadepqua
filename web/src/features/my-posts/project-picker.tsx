"use client";

import { useEffect, useState } from "react";
import { Field, inputClass } from "@/components/form";
import { bff } from "@/lib/api/bff";

export interface ProjectChoice {
  publicId: number;
  title: string;
}

/**
 * "Thuộc dự án" (UC-POST-10): live project pages in the post's province. The API checks
 * the choice again when the post is saved.
 */
export function ProjectPicker({
  id,
  provinceCode,
  value,
  error,
  onChange,
}: {
  id: string;
  provinceCode: string;
  value: ProjectChoice | null;
  error?: string;
  onChange: (value: ProjectChoice | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<{ province: string; q: string; items: (ProjectChoice & { place: string })[] } | null>(null);

  useEffect(() => {
    if (!provinceCode) return;
    const timer = setTimeout(() => {
      void bff
        .GET("/api/v1/projects/options", { params: { query: { provinceCode, q: query.trim() || undefined } } })
        .then((result) => setOptions({ province: provinceCode, q: query, items: result.data?.data ?? [] }))
        .catch(() => undefined);
    }, 250);
    return () => clearTimeout(timer);
  }, [provinceCode, query]);

  const items = options?.province === provinceCode ? options.items : [];
  const list = value && !items.some((p) => p.publicId === value.publicId) ? [{ ...value, place: "" }, ...items] : items;
  if (!provinceCode) return null;

  return (
    <Field label="Thuộc dự án" htmlFor={id} error={error} hint="Tin sẽ hiện trên trang dự án. Bỏ trống nếu không thuộc dự án nào." className="md:col-span-2">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <input aria-label="Tìm dự án" placeholder="Tìm theo tên dự án" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} className={inputClass} />
        <select
          id={id}
          value={value?.publicId ?? ""}
          onChange={(e) => {
            const picked = list.find((p) => p.publicId === Number(e.target.value));
            onChange(picked ? { publicId: picked.publicId, title: picked.title } : null);
          }}
          className={inputClass}
        >
          <option value="">Không thuộc dự án</option>
          {list.map((p) => (
            <option key={p.publicId} value={p.publicId}>
              {p.place ? `${p.title} · ${p.place}` : p.title}
            </option>
          ))}
        </select>
      </div>
    </Field>
  );
}
