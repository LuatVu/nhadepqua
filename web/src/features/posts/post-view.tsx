import { Building2, ChevronRight, CircleAlert, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { FavoriteButton } from "@/features/favorites/favorite-button";
import { VipBadge } from "@/components/vip-badge";
import { getPropertyTypes, type PostDetail } from "@/lib/api/public";
import { formatArea, formatDate, formatPrice } from "@/lib/format/price";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { listingPath, type Tx } from "@/lib/seo/listing-url";

export async function postBreadcrumbs(post: PostDetail) {
  const types = await getPropertyTypes();
  const tx = post.transactionType.code as Tx;
  const typeSlug = types.find((t) => t.code === post.propertyType.code)?.slug;
  const head = `${post.transactionType.label} ${post.propertyType.label.toLowerCase()}`;
  return [
    { name: "Trang chủ", path: "/" },
    { name: head, path: listingPath({ tx, typeSlug }) },
    { name: post.province.name, path: listingPath({ tx, typeSlug, provinceSlug: post.province.slug }) },
    {
      name: post.ward.name,
      path: listingPath({ tx, typeSlug, provinceSlug: post.province.slug, wardSlug: post.ward.slug }),
    },
    { name: post.title, path: post.path },
  ];
}

/** Post detail (UC-POST-05). Expired posts stay visible with a notice and noindex (seo.md). */
export async function PostView({ post }: { post: PostDetail }) {
  const crumbs = await postBreadcrumbs(post);
  const unit = post.transactionType.code === "RENT" ? "month" : "total";
  const expired = post.status === "EXPIRED";
  const [cover, ...rest] = post.images;
  const specs: [string, string | null][] = [
    ["Loại nhà đất", post.propertyType.label],
    ["Diện tích", formatArea(post.areaM2)],
    ["Phòng ngủ", post.bedrooms ? String(post.bedrooms) : null],
    ["Phòng tắm", post.bathrooms ? String(post.bathrooms) : null],
    ["Số tầng", post.floors ? String(post.floors) : null],
    ["Mặt tiền", post.frontageM ? `${post.frontageM} m` : null],
    ["Đường vào", post.roadWidthM ? `${post.roadWidthM} m` : null],
    ["Hướng nhà", post.direction?.label ?? null],
    ["Pháp lý", post.legalStatus?.label ?? null],
    ["Nội thất", post.furniture?.label ?? null],
  ];

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(crumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "RealEstateListing",
          name: post.title,
          url: absoluteUrl(post.path),
          datePosted: post.publishedAt ?? undefined,
          image: post.images.map((i) => i.url),
          description: post.description.slice(0, 500),
          ...(post.price !== null && {
            offers: {
              "@type": "Offer",
              price: post.price,
              priceCurrency: "VND",
              availability: expired ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
            },
          }),
          contentLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              streetAddress: post.address ?? undefined,
              addressLocality: post.ward.name,
              addressRegion: post.province.name,
              addressCountry: "VN",
            },
          },
        }}
      />
      <Breadcrumbs items={crumbs} />

      {expired ? (
        <p role="status" className="mt-4 flex items-center gap-2 rounded-md bg-highlight-soft p-3 font-medium text-vip-gold-text">
          <CircleAlert size={20} aria-hidden="true" />
          Tin này đã hết hạn hiển thị. Thông tin có thể không còn chính xác.
        </p>
      ) : null}

      <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_340px]">
        <article>
          <div className="grid gap-2">
            <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-surface-muted sm:aspect-[16/9]">
              {cover ? (
                <Image src={cover.url} alt={cover.alt} fill priority sizes="(min-width: 1024px) 860px, 100vw" className="object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Image src="/brand/nhadepqua_logo.svg" alt="" width={180} height={42} unoptimized className="opacity-30" />
                </div>
              )}
            </div>
            {rest.length > 0 ? (
              <ul className="grid grid-cols-4 gap-2">
                {rest.slice(0, 8).map((image) => (
                  <li key={image.url} className="relative aspect-[4/3] overflow-hidden rounded-sm">
                    <Image src={image.url} alt={image.alt} fill sizes="200px" className="object-cover" />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <VipBadge level={post.vipLevel} />
            <span className="text-sm text-text-secondary">
              Đăng ngày <time dateTime={post.publishedAt ?? undefined}>{formatDate(post.publishedAt)}</time>
            </span>
          </div>
          <h1 className="mt-2 text-h2-sm font-bold sm:text-h2">{post.title}</h1>
          <p className="mt-2 flex items-start gap-1 text-text-secondary">
            <MapPin size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
            {[post.address, post.ward.name, post.province.name].filter(Boolean).join(", ")}
          </p>
          {post.project ? (
            <p className="mt-1 flex items-start gap-1 text-text-secondary">
              <Building2 size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Thuộc dự án{" "}
                <Link href={post.project.path} className="font-medium text-action-hover hover:underline">
                  {post.project.title}
                </Link>
              </span>
            </p>
          ) : null}

          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-y border-border py-4 tabular-nums">
            <div>
              <dt className="text-sm text-text-secondary">Giá</dt>
              <dd className="text-h4 font-bold text-price">{formatPrice(post.price, unit)}</dd>
            </div>
            <div>
              <dt className="text-sm text-text-secondary">Diện tích</dt>
              <dd className="text-h4 font-bold">{formatArea(post.areaM2)}</dd>
            </div>
            {post.pricePerM2 && unit === "total" ? (
              <div>
                <dt className="text-sm text-text-secondary">Đơn giá</dt>
                <dd className="text-h4 font-bold">{formatPrice(post.pricePerM2, "m2")}</dd>
              </div>
            ) : null}
          </dl>

          <section aria-labelledby="desc-heading" className="mt-6">
            <h2 id="desc-heading" className="text-lg font-bold">Thông tin mô tả</h2>
            <p className="mt-2 whitespace-pre-line leading-relaxed">{post.description}</p>
          </section>

          <section aria-labelledby="spec-heading" className="mt-6">
            <h2 id="spec-heading" className="text-lg font-bold">Đặc điểm nhà đất</h2>
            <dl className="mt-2 grid overflow-hidden rounded-md border border-border bg-surface sm:grid-cols-2">
              {specs
                .filter((entry): entry is [string, string] => entry[1] !== null)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4 border-b border-border px-4 py-3 text-sm">
                    <dt className="text-text-secondary">{label}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
            </dl>
          </section>
        </article>

        <aside aria-label="Liên hệ" className="lg:sticky lg:top-4 lg:self-start">
          <div className="rounded-md border border-border bg-surface p-5 shadow-card">
            <p className="text-sm text-text-secondary">Liên hệ</p>
            <p className="mt-1 text-lg font-bold">{post.contactName}</p>
            <a
              href={`tel:${post.contactPhone}`}
              className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-sm bg-action font-medium text-surface hover:bg-action-hover"
            >
              <Phone size={20} aria-hidden="true" />
              Gọi {post.contactPhone}
            </a>
            {post.status === "PUBLISHED" ? (
              <div className="mt-3 [&>button]:w-full [&>button]:justify-center">
                <FavoriteButton publicId={post.publicId} variant="inline" />
              </div>
            ) : null}
            {post.ownerPage ? <OwnerPageLink page={post.ownerPage} /> : null}
          </div>
        </aside>
      </div>
    </main>
  );
}

/** The poster's agent or business page, when live (the backend picks which). */
function OwnerPageLink({ page }: { page: NonNullable<PostDetail["ownerPage"]> }) {
  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="flex items-center gap-3">
        <span
          className={`relative flex size-12 shrink-0 items-center justify-center overflow-hidden bg-action-soft font-bold text-action-hover ${
            page.kind === "BUSINESS_PAGE" ? "rounded-sm" : "rounded-full"
          }`}
        >
          {page.avatarUrl ? (
            <Image src={page.avatarUrl} alt="" fill sizes="48px" className="object-cover" />
          ) : (
            page.title.charAt(0).toUpperCase()
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate font-bold">{page.title}</p>
          <span className="mt-0.5 inline-block rounded-full bg-action-soft px-2 py-0.5 text-caption font-bold text-action-hover">
            {page.kindLabel}
          </span>
        </div>
      </div>
      {page.summary ? <p className="mt-2 line-clamp-2 text-sm text-text-secondary">{page.summary}</p> : null}
      <Link
        href={page.path}
        className="mt-2 flex min-h-11 items-center justify-between font-medium text-action-hover hover:underline"
      >
        Xem trang {page.kindLabel.toLowerCase()}
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </div>
  );
}
