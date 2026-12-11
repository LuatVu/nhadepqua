import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";
import { PostGrid } from "@/components/post-card";
import type { Schemas } from "@/lib/api/client";
import { getPropertyTypes, getProvinces, getWardCounts, getWards, searchPosts } from "@/lib/api/public";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { listingPath, type Tx } from "@/lib/seo/listing-url";
import {
  PAGE_SIZE,
  PRICE_RANGES,
  SORTS,
  apiSort,
  listingQuery,
  type ListingParams,
} from "./listing-params";

type Listing = Schemas["ResolvedListingDto"];

export function listingSearch(listing: Listing, params: ListingParams) {
  return {
    transactionType: listing.transactionType as Tx,
    propertyType: listing.propertyType ?? undefined,
    provinceCode: listing.provinceCode ?? undefined,
    wardCode: listing.wardCode ?? undefined,
    q: params.q || undefined,
    priceMin: params.priceMin,
    priceMax: params.priceMax,
    sort: apiSort(params.sort),
    page: params.page,
    pageSize: PAGE_SIZE,
  };
}

/** Listing page body (UC-SEARCH-01, UC-SEO-01): heading, filters, results, internal links. */
export async function ListingView({
  listing,
  path,
  params,
}: {
  listing: Listing;
  path: string;
  params: ListingParams;
}) {
  const tx = listing.transactionType as Tx;
  const [result, provinces, propertyTypes] = await Promise.all([
    searchPosts(listingSearch(listing, params)),
    getProvinces(),
    getPropertyTypes(),
  ]);
  const totalPages = Math.ceil(result.meta.total / PAGE_SIZE);
  const province = provinces.find((p) => p.code === listing.provinceCode);
  const typeSlug = propertyTypes.find((t) => t.code === listing.propertyType)?.slug;
  const keep = { q: params.q, priceMin: params.priceMin, priceMax: params.priceMax, sort: params.sort };
  // Province page (no ward yet): links down to the wards that have posts.
  const wardLinks =
    province && !listing.wardCode ? await wardsWithPosts(tx, province.code, listing.propertyType) : [];

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(listing.breadcrumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: listing.h1,
          numberOfItems: result.data.length,
          itemListElement: result.data.map((post, index) => ({
            "@type": "ListItem",
            position: (params.page - 1) * PAGE_SIZE + index + 1,
            url: absoluteUrl(post.path),
            name: post.title,
          })),
        }}
      />
      <Breadcrumbs items={listing.breadcrumbs} />
      <h1 className="mt-3 text-h1-sm font-bold sm:text-h1">{listing.h1}</h1>
      <p className="mt-1 text-text-secondary">
        {result.meta.total > 0 ? `Có ${result.meta.total.toLocaleString("vi-VN")} tin đăng` : "Chưa có tin đăng"}
        {params.q ? ` cho từ khoá "${params.q}"` : ""}
      </p>

      <div className="mt-5 flex flex-col gap-3">
        <ChipRow label="Khoảng giá">
          <Chip href={`${path}${listingQuery({ ...keep, priceMin: undefined, priceMax: undefined })}`} active={params.priceMin === undefined && params.priceMax === undefined}>
            Tất cả
          </Chip>
          {PRICE_RANGES[tx].map((range) => {
            const min = "min" in range ? range.min : undefined;
            const max = "max" in range ? range.max : undefined;
            return (
              <Chip
                key={range.label}
                href={`${path}${listingQuery({ ...keep, priceMin: min, priceMax: max })}`}
                active={params.priceMin === min && params.priceMax === max}
              >
                {range.label}
              </Chip>
            );
          })}
        </ChipRow>
        <ChipRow label="Sắp xếp">
          {SORTS.map((sort) => (
            <Chip key={sort.value} href={`${path}${listingQuery({ ...keep, sort: sort.value })}`} active={params.sort === sort.value}>
              {sort.label}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <div className="mt-6">
        {result.data.length > 0 ? (
          <PostGrid posts={result.data} />
        ) : (
          <div className="rounded-md border border-border bg-surface p-8 text-center">
            <p className="font-medium">Không có tin phù hợp.</p>
            <p className="mt-1 text-text-secondary">Thử bỏ bớt bộ lọc hoặc xem khu vực khác.</p>
          </div>
        )}
        <Pagination
          page={params.page}
          totalPages={totalPages}
          hrefFor={(page) => `${path}${listingQuery({ ...keep, page })}`}
        />
      </div>

      {listing.intro && params.page === 1 ? (
        <section aria-label="Giới thiệu" className="mt-10 rounded-md border border-border bg-surface p-6">
          <LimitedMarkdown source={listing.intro} />
        </section>
      ) : null}

      <nav aria-label="Khu vực và loại nhà đất liên quan" className="mt-12 grid gap-8 md:grid-cols-2">
        <section>
          <h2 className="mb-3 text-lg font-bold">Theo loại nhà đất</h2>
          <ul className="flex flex-wrap gap-2">
            {propertyTypes.map((type) => (
              <li key={type.code}>
                <Link
                  href={listingPath({ tx, typeSlug: type.slug, provinceSlug: province?.slug })}
                  className="inline-flex min-h-10 items-center rounded-full border border-border bg-surface px-3 text-sm hover:border-action hover:text-action-hover"
                >
                  {type.label}
                  {province ? ` ${province.name}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {wardLinks.length > 0 && province ? (
          <section>
            <h2 className="mb-3 text-lg font-bold">Theo phường / xã</h2>
            <WardLinkList links={wardLinks.slice(0, WARD_LINKS_SHOWN)} tx={tx} typeSlug={typeSlug} provinceSlug={province.slug} />
            {wardLinks.length > WARD_LINKS_SHOWN ? (
              // Still plain links in the HTML (crawlable); <details> only folds them.
              <details className="mt-2">
                <summary className="inline-flex min-h-10 cursor-pointer items-center font-medium text-action-hover">
                  Xem thêm {wardLinks.length - WARD_LINKS_SHOWN} phường / xã
                </summary>
                <WardLinkList links={wardLinks.slice(WARD_LINKS_SHOWN)} tx={tx} typeSlug={typeSlug} provinceSlug={province.slug} />
              </details>
            ) : null}
          </section>
        ) : null}
        {!province ? (
          <section>
            <h2 className="mb-3 text-lg font-bold">Theo tỉnh thành</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
              {provinces.map((p) => (
                <li key={p.code}>
                  <Link href={listingPath({ tx, typeSlug, provinceSlug: p.slug })} className="text-text-secondary hover:text-action-hover hover:underline">
                    {p.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </nav>
    </main>
  );
}

const WARD_LINKS_SHOWN = 30;

type WardLink = { slug: string; fullName: string; total: number };

/** Wards of a province that have posts, most posts first, with their names. */
async function wardsWithPosts(tx: Tx, provinceCode: string, propertyType: string | null): Promise<WardLink[]> {
  const [counts, wards] = await Promise.all([
    getWardCounts({ transactionType: tx, provinceCode, propertyType: propertyType ?? undefined }),
    getWards(provinceCode),
  ]);
  const byCode = new Map((wards ?? []).map((w) => [w.code, w]));
  return counts.flatMap(({ wardCode, total }) => {
    const ward = byCode.get(wardCode);
    return ward ? [{ slug: ward.slug, fullName: ward.fullName, total }] : [];
  });
}

function WardLinkList({
  links,
  tx,
  typeSlug,
  provinceSlug,
}: {
  links: WardLink[];
  tx: Tx;
  typeSlug?: string;
  provinceSlug: string;
}) {
  return (
    <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
      {links.map((ward) => (
        <li key={ward.slug}>
          <Link
            href={listingPath({ tx, typeSlug, provinceSlug, wardSlug: ward.slug })}
            className="text-text-secondary hover:text-action-hover hover:underline"
          >
            {ward.fullName} <span className="tabular-nums">({ward.total})</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 text-sm text-text-secondary">{label}</span>
      {children}
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm ${
        active ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
      }`}
    >
      {children}
    </Link>
  );
}
