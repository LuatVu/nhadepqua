"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { PropertyType, Province } from "@/lib/api/public";
import { listingPath, type Tx } from "@/lib/seo/listing-url";

const TABS: { tx: Tx; label: string }[] = [
  { tx: "SELL", label: "Mua bán" },
  { tx: "RENT", label: "Cho thuê" },
];

/** Hero search: goes to the flat SEO listing URL, keyword as ?q (UC-SEARCH-01). */
export function SearchForm({
  provinces,
  propertyTypes,
}: {
  provinces: Province[];
  propertyTypes: PropertyType[];
}) {
  const router = useRouter();
  const id = useId();
  const [tx, setTx] = useState<Tx>("SELL");
  const [typeSlug, setTypeSlug] = useState("");
  const [provinceSlug, setProvinceSlug] = useState("");
  const [keyword, setKeyword] = useState("");

  const target = () => {
    const path = listingPath({ tx, typeSlug, provinceSlug });
    const q = keyword.trim();
    return q ? `${path}?q=${encodeURIComponent(q)}` : path;
  };

  const field =
    "h-12 w-full rounded-sm border border-border-input bg-surface px-3 text-text focus:outline-2 focus:outline-action";

  return (
    <form
      role="search"
      aria-label="Tìm kiếm nhà đất"
      onSubmit={(event) => {
        event.preventDefault();
        router.push(target());
      }}
      className="rounded-md bg-surface p-4 text-text shadow-pop sm:p-5"
    >
      <div role="radiogroup" aria-label="Loại giao dịch" className="mb-4 flex gap-6 border-b border-border">
        {TABS.map((tab) => (
          <button
            key={tab.tx}
            type="button"
            role="radio"
            aria-checked={tx === tab.tx}
            onClick={() => setTx(tab.tx)}
            className={`-mb-px min-h-11 border-b-2 font-medium ${
              tx === tab.tx ? "border-action text-action-hover" : "border-transparent text-text-secondary"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.4fr_auto]">
        <div>
          <label htmlFor={`${id}-type`} className="mb-1 block text-sm text-text-secondary">
            Loại nhà đất
          </label>
          <select id={`${id}-type`} value={typeSlug} onChange={(e) => setTypeSlug(e.target.value)} className={field}>
            <option value="">Tất cả loại</option>
            {propertyTypes.map((t) => (
              <option key={t.code} value={t.slug}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-province`} className="mb-1 block text-sm text-text-secondary">
            Tỉnh / thành phố
          </label>
          <select
            id={`${id}-province`}
            value={provinceSlug}
            onChange={(e) => setProvinceSlug(e.target.value)}
            className={field}
          >
            <option value="">Toàn quốc</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-q`} className="mb-1 block text-sm text-text-secondary">
            Từ khoá
          </label>
          <input
            id={`${id}-q`}
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Ví dụ: căn hộ 2 phòng ngủ"
            maxLength={200}
            className={field}
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-12 items-center justify-center gap-2 self-end rounded-sm bg-action px-6 font-medium text-surface hover:bg-action-hover"
        >
          <Search size={20} aria-hidden="true" />
          Tìm kiếm
        </button>
      </div>
    </form>
  );
}
