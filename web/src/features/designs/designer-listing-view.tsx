import { BadgeCheck, DraftingCompass, MapPin, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import type { Schemas } from "@/lib/api/client";
import { type DesignerCard, searchDesigners } from "@/lib/api/public";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { PAGE_PARAM } from "@/lib/seo/listing-url";

export type DesignerListing = Schemas["ResolvedDesignerListingDto"];
export const DESIGNER_PAGE_SIZE = 24;
const NEWEST = "moi";

export interface DesignerListingParams {
  q: string;
  newest: boolean;
  page: number;
  /** Searched or re-sorted: noindex, canonical to the plain list */
  hasFilters: boolean;
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** ?q=, ?sap-xep=moi, ?trang=N. */
export function parseDesignerListingParams(searchParams: Record<string, string | string[] | undefined>): DesignerListingParams {
  const q = (first(searchParams.q) ?? "").trim().slice(0, 100);
  const newest = first(searchParams["sap-xep"]) === NEWEST;
  const page = Number(first(searchParams[PAGE_PARAM]));
  return { q, newest, page: Number.isInteger(page) && page > 1 && page <= 500 ? page : 1, hasFilters: Boolean(q) || newest };
}

export function designerListingSearch(params: DesignerListingParams) {
  return {
    q: params.q || undefined,
    sort: params.newest ? ("newest" as const) : undefined,
    page: params.page,
    pageSize: DESIGNER_PAGE_SIZE,
  };
}

function pageHref(path: string, params: DesignerListingParams, page: number): string {
  const query = new URLSearchParams();
  if (params.q) query.set("q", params.q);
  if (params.newest) query.set("sap-xep", NEWEST);
  if (page > 1) query.set(PAGE_PARAM, String(page));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/** /nha-thiet-ke: designers with approved designs, searchable by name. */
export async function DesignerListingView({ listing, path, params }: { listing: DesignerListing; path: string; params: DesignerListingParams }) {
  const result = await searchDesigners(designerListingSearch(params));
  const totalPages = Math.ceil(result.meta.total / DESIGNER_PAGE_SIZE);

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(listing.breadcrumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: listing.h1,
          numberOfItems: result.data.length,
          itemListElement: result.data.map((designer, index) => ({
            "@type": "ListItem",
            position: (params.page - 1) * DESIGNER_PAGE_SIZE + index + 1,
            url: absoluteUrl(designer.path),
            name: designer.displayName,
          })),
        }}
      />
      <Breadcrumbs items={listing.breadcrumbs} />
      <h1 className="mt-3 text-h1-sm font-bold sm:text-h1">{listing.h1}</h1>
      <p className="mt-1 text-text-secondary">{result.meta.total.toLocaleString("vi-VN")} nhà thiết kế có mẫu nhà đang giới thiệu</p>

      <form action={path} className="mt-5 flex flex-wrap items-end gap-3 rounded-md border border-border bg-surface p-4">
        <label className="flex min-w-60 flex-[2] flex-col gap-1 text-sm font-medium text-text-secondary">
          Tên nhà thiết kế
          <input
            name="q"
            type="search"
            defaultValue={params.q}
            maxLength={100}
            placeholder="Ví dụ: Kiến trúc An Nhiên"
            className="min-h-11 rounded-sm border border-border-input px-3 text-base font-normal text-text"
          />
        </label>
        <label className="flex min-w-44 flex-1 flex-col gap-1 text-sm font-medium text-text-secondary">
          Sắp xếp
          <select
            name="sap-xep"
            defaultValue={params.newest ? NEWEST : ""}
            className="min-h-11 rounded-sm border border-border-input bg-surface px-3 text-base font-normal text-text"
          >
            <option value="">Nhiều mẫu nhất</option>
            <option value={NEWEST}>Mới tham gia</option>
          </select>
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-5 font-medium text-surface hover:bg-action-hover">
          <Search size={18} aria-hidden="true" />
          Tìm
        </button>
      </form>

      <div className="mt-5">
        {result.data.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {result.data.map((designer, i) => (
              <li key={designer.publicId}>
                <DesignerCardView designer={designer} priority={i < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-md border border-border bg-surface p-6 text-text-secondary">
            {params.q ? `Không tìm thấy nhà thiết kế nào tên "${params.q}".` : "Chưa có nhà thiết kế nào."}
          </p>
        )}
      </div>
      <Pagination page={params.page} totalPages={totalPages} hrefFor={(p) => pageHref(path, params, p)} />

      {listing.intro && params.page === 1 && !params.hasFilters ? (
        <section className="mt-8 rounded-md border border-border bg-surface p-6">
          <LimitedMarkdown source={listing.intro} />
        </section>
      ) : null}

    </main>
  );
}

function DesignerCardView({ designer, priority }: { designer: DesignerCard; priority: boolean }) {
  const previews = designer.previewUrls.slice(0, 3);
  return (
    <article className="relative flex h-full flex-col gap-3.5 rounded-md border border-border bg-surface p-4 shadow-card">
      <div className="flex items-center gap-3">
        <span className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-action-soft text-xl font-bold text-action-hover">
          {designer.avatarUrl ? (
            <Image src={designer.avatarUrl} alt="" fill sizes="56px" className="object-cover" />
          ) : (
            designer.displayName.charAt(0).toUpperCase()
          )}
        </span>
        <div className="min-w-0">
          <h3 className="flex items-center gap-1 font-bold leading-snug">
            {/* The whole card is clickable through this link's ::after. */}
            <Link href={designer.path} className="after:absolute after:inset-0 after:rounded-md hover:text-action-hover">
              {designer.displayName}
            </Link>
            {designer.verified ? <BadgeCheck size={18} className="shrink-0 text-action" aria-label="Đã xác minh" /> : null}
          </h3>
          {designer.provinceName ? (
            <p className="flex items-center gap-1 text-sm text-text-secondary">
              <MapPin size={14} aria-hidden="true" />
              {designer.provinceName}
            </p>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <span key={i} className="relative aspect-[4/3] overflow-hidden rounded-sm bg-action-soft">
            {previews[i] ? (
              <Image src={previews[i]} alt="" fill priority={priority && i === 0} sizes="(min-width: 1024px) 130px, 30vw" className="object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center text-action-border">
                <DraftingCompass size={20} aria-hidden="true" />
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="mt-auto flex items-center justify-between gap-2 text-sm text-text-secondary">
        <span>
          {designer.designCount.toLocaleString("vi-VN")} mẫu nhà
          {designer.houseTypes.length ? ` · ${designer.houseTypes.join(", ")}` : ""}
        </span>
        <span className="shrink-0 font-medium text-action-hover">Xem hồ sơ</span>
      </p>
    </article>
  );
}
