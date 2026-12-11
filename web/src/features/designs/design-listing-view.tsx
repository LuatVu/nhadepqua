import { X } from "lucide-react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { inputClass } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";
import type { Schemas } from "@/lib/api/client";
import { getDesignOptions, searchDesigns, type DesignOptions } from "@/lib/api/public";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { DesignGrid } from "./design-card";
import { lotLabel } from "./design-format";
import {
  DESIGN_PAGE_SIZE,
  DESIGN_SORTS,
  apiDesignSort,
  designQuery,
  type DesignListingParams,
} from "./design-listing-params";

type DesignListing = Schemas["ResolvedDesignListingDto"];

export function designListingSearch(listing: DesignListing, params: DesignListingParams) {
  return {
    houseType: listing.houseType ?? undefined,
    style: listing.style ?? params.style,
    floors: params.floors,
    lot: params.lot,
    bedrooms: params.bedrooms,
    costMax: params.costMax,
    sort: apiDesignSort(params.sort),
    page: params.page,
    pageSize: DESIGN_PAGE_SIZE,
  };
}

/** Design listing page (UC-DESIGN-01): heading, filters, cards, links to other listings. */
export async function DesignListingView({
  listing,
  path,
  params,
}: {
  listing: DesignListing;
  path: string;
  params: DesignListingParams;
}) {
  const [result, options] = await Promise.all([searchDesigns(designListingSearch(listing, params)), getDesignOptions()]);
  const totalPages = Math.ceil(result.meta.total / DESIGN_PAGE_SIZE);
  const pills = activeFilters(params, options, Boolean(listing.style));

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(listing.breadcrumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: listing.h1,
          numberOfItems: result.data.length,
          itemListElement: result.data.map((design, index) => ({
            "@type": "ListItem",
            position: (params.page - 1) * DESIGN_PAGE_SIZE + index + 1,
            url: absoluteUrl(design.path),
            name: design.title,
          })),
        }}
      />
      <Breadcrumbs items={[{ name: "Trang chủ", path: "/" }, ...listing.breadcrumbs]} />

      <h1 className="mt-3 text-h1-sm font-bold sm:text-h1">{listing.h1}</h1>
      <p className="mt-2 text-text-secondary">
        {result.meta.total > 0
          ? `${result.meta.total.toLocaleString("vi-VN")} mẫu thiết kế, tải bản vẽ miễn phí. Bản vẽ mang tính tham khảo.`
          : "Chưa có mẫu thiết kế phù hợp."}
      </p>

      <section aria-label="Bộ lọc" className="mt-5 flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-24 text-sm font-medium text-text-secondary">Kiểu nhà</span>
          <HouseTypeChip href="/mau-nha" active={!listing.houseType}>
            Tất cả
          </HouseTypeChip>
          {options.houseTypes.map((type) => (
            <HouseTypeChip key={type.code} href={`/mau-${type.slug}`} active={listing.houseType === type.code}>
              {type.label}
            </HouseTypeChip>
          ))}
        </div>

        {/* A plain GET form: works without JavaScript and keeps filtered URLs shareable. */}
        <form method="get" action={path} className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[repeat(6,minmax(0,1fr))_auto] lg:items-end">
          <Select label="Số tầng" name="tang" value={params.floors} options={options.floors.map((n) => [n, `${n} tầng`])} />
          <Select label="Kích thước đất" name="dat" value={params.lot} options={options.lots.map((lot) => [lot, lotLabel(lot)])} />
          {listing.style ? null : (
            <Select label="Phong cách" name="phong-cach" value={params.style} options={options.styles.map((s) => [s.code, s.label])} />
          )}
          <Select label="Phòng ngủ" name="phong-ngu" value={params.bedrooms} options={options.bedrooms.map((n) => [n, `Từ ${n}`])} />
          <Select label="Chi phí xây ước tính" name="chi-phi" value={params.costMax} options={options.costs.map((c) => [c.max, c.label])} />
          <Select
            label="Sắp xếp"
            name="sap-xep"
            value={params.sort}
            options={DESIGN_SORTS.map((s) => [s.value, s.label])}
            allLabel={null}
          />
          <button type="submit" className="min-h-11 rounded-sm bg-action px-5 font-medium text-surface hover:bg-action-hover">
            Lọc
          </button>
        </form>

        {pills.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-text-secondary">Đang lọc:</span>
            {pills.map((pill) => (
              <Link
                key={pill.label}
                href={`${path}${designQuery({ ...params, ...pill.clear, page: 1 })}`}
                aria-label={`Bỏ lọc ${pill.label}`}
                className="inline-flex items-center gap-1 rounded-full bg-action-soft px-3 py-1.5 font-medium text-action-hover"
              >
                {pill.label}
                <X size={14} aria-hidden="true" />
              </Link>
            ))}
            <Link href={path} className="ml-1 text-action-hover hover:underline">
              Xoá lọc
            </Link>
          </div>
        ) : null}
      </section>

      <div className="mt-6">
        {result.data.length > 0 ? (
          <DesignGrid designs={result.data} />
        ) : (
          <div className="rounded-md border border-border bg-surface p-8 text-center">
            <p className="font-medium">Không có mẫu phù hợp.</p>
            <p className="mt-1 text-text-secondary">Thử bỏ bớt bộ lọc hoặc xem kiểu nhà khác.</p>
          </div>
        )}
        <Pagination page={params.page} totalPages={totalPages} hrefFor={(page) => `${path}${designQuery({ ...params, page })}`} />
      </div>

      {listing.intro && params.page === 1 ? (
        <section aria-label="Giới thiệu" className="mt-10 rounded-md border border-border bg-surface p-6">
          <LimitedMarkdown source={listing.intro} />
        </section>
      ) : null}

      <nav aria-label="Mẫu nhà liên quan" className="mt-10 grid gap-6 rounded-md border border-border bg-surface p-6 md:grid-cols-2">
        <section>
          <h2 className="mb-2 text-h4 font-bold">Tìm theo kiểu nhà</h2>
          <LinkList links={options.houseTypes.map((t) => ({ href: `/mau-${t.slug}`, label: `Mẫu ${t.label.toLowerCase()}` }))} />
        </section>
        <section>
          <h2 className="mb-2 text-h4 font-bold">Tìm theo phong cách</h2>
          <LinkList links={options.styles.map((s) => ({ href: `/mau-nha-${s.slug}`, label: `Nhà ${s.label.toLowerCase()}` }))} />
        </section>
      </nav>
    </main>
  );
}

function activeFilters(params: DesignListingParams, options: DesignOptions, styleFixed: boolean) {
  const pills: { label: string; clear: Partial<DesignListingParams> }[] = [];
  if (params.floors) pills.push({ label: `${params.floors} tầng`, clear: { floors: undefined } });
  if (params.lot) pills.push({ label: lotLabel(params.lot), clear: { lot: undefined } });
  const style = options.styles.find((s) => s.code === params.style);
  if (style && !styleFixed) pills.push({ label: style.label, clear: { style: undefined } });
  if (params.bedrooms) pills.push({ label: `Từ ${params.bedrooms} phòng ngủ`, clear: { bedrooms: undefined } });
  const cost = options.costs.find((c) => c.max === params.costMax);
  if (cost) pills.push({ label: cost.label, clear: { costMax: undefined } });
  return pills;
}

function HouseTypeChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm ${
        active ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface text-text-secondary hover:border-action"
      }`}
    >
      {children}
    </Link>
  );
}

function Select({
  label,
  name,
  value,
  options,
  allLabel = "Tất cả",
}: {
  label: string;
  name: string;
  value: string | number | undefined;
  options: [string | number, string][];
  allLabel?: string | null;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-text-secondary">
      {label}
      <select name={name} defaultValue={value === undefined ? "" : String(value)} className={inputClass}>
        {allLabel ? <option value="">{allLabel}</option> : null}
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={String(optionValue)}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

function LinkList({ links }: { links: { href: string; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} className="text-action-hover hover:underline">
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
