import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import type { Schemas } from "@/lib/api/client";
import { getLandingProvinces, getProvinces, searchLandings, type LandingKind } from "@/lib/api/public";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { LANDING_LISTING, PAGE_PARAM, landingListingPath } from "@/lib/seo/listing-url";
import { LandingCardGrid } from "./landing-card";

export type LandingListing = Schemas["ResolvedLandingListingDto"];
export const LANDING_PAGE_SIZE = 24;

/** ?trang=N, nothing else: listings of landing pages have no filters (L6). */
export function landingListingPage(searchParams: Record<string, string | string[] | undefined>): number {
  const raw = searchParams[PAGE_PARAM];
  const page = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(page) && page > 1 && page <= 500 ? page : 1;
}

export function landingListingSearch(listing: LandingListing, page: number) {
  return {
    kind: listing.kind as LandingKind,
    provinceCode: listing.provinceCode ?? undefined,
    page,
    pageSize: LANDING_PAGE_SIZE,
  };
}

/** /du-an, /moi-gioi, /doanh-nghiep and their province pages (UC-PROJECT-01, L6). */
export async function LandingListingView({ listing, path, page }: { listing: LandingListing; path: string; page: number }) {
  const kind = listing.kind as LandingKind;
  const [result, withPages] = await Promise.all([searchLandings(landingListingSearch(listing, page)), getLandingProvinces(kind)]);
  // Only provinces with pages; the province being viewed stays listed even when it has none.
  const provinces =
    listing.provinceCode && !withPages.some((p) => p.code === listing.provinceCode)
      ? (await getProvinces()).filter((p) => p.code === listing.provinceCode || withPages.some((w) => w.code === p.code))
      : withPages;
  const totalPages = Math.ceil(result.meta.total / LANDING_PAGE_SIZE);
  const noun = LANDING_LISTING[kind].label.toLowerCase();

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(listing.breadcrumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: listing.h1,
          numberOfItems: result.data.length,
          itemListElement: result.data.map((card, index) => ({
            "@type": "ListItem",
            position: (page - 1) * LANDING_PAGE_SIZE + index + 1,
            url: absoluteUrl(card.path),
            name: card.title,
          })),
        }}
      />
      <Breadcrumbs items={listing.breadcrumbs} />
      <h1 className="mt-3 text-h1-sm font-bold sm:text-h1">{listing.h1}</h1>
      <p className="mt-1 text-text-secondary">
        {result.meta.total.toLocaleString("vi-VN")} {noun}
      </p>

      {provinces.length > 0 ? (
        <nav aria-label="Theo tỉnh thành" className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <ProvinceLink href={landingListingPath(kind)} active={!listing.provinceCode} label="Toàn quốc" />
          {provinces.map((province) => (
            <ProvinceLink
              key={province.code}
              href={landingListingPath(kind, province.slug)}
              active={listing.provinceCode === province.code}
              label={province.name}
            />
          ))}
        </nav>
      ) : null}

      <div className="mt-5">
        {result.data.length > 0 ? (
          <LandingCardGrid cards={result.data} />
        ) : (
          <p className="rounded-md border border-border bg-surface p-6 text-text-secondary">Chưa có {noun} nào ở khu vực này.</p>
        )}
      </div>
      <Pagination page={page} totalPages={totalPages} hrefFor={(p) => (p === 1 ? path : `${path}?${PAGE_PARAM}=${p}`)} />
      {listing.intro && page === 1 ? (
        <section className="mt-8 rounded-md border border-border bg-surface p-6">
          <LimitedMarkdown source={listing.intro} />
        </section>
      ) : null}
    </main>
  );
}

function ProvinceLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm ${
        active ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action-border"
      }`}
    >
      {label}
    </Link>
  );
}
