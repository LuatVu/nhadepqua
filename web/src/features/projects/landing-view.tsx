import { BadgeInfo, Building2, ChevronRight, MapPin, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Notice } from "@/components/form";
import { PostGrid } from "@/components/post-card";
import { ShareButton } from "@/components/share-button";
import { getLandingPosts, getLandingReportReasons, type LandingKind, type LandingPage } from "@/lib/api/public";
import { formatPrice } from "@/lib/format/price";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { LANDING_LISTING, landingListingPath } from "@/lib/seo/listing-url";
import { Avatar } from "../designs/design-view";
import { ReportLink } from "../designs/report-link";
import { LandingCardGrid } from "./landing-card";
import { zaloHref } from "./landing-format";
import { LandingMap, ViewBeacon } from "./landing-map";
import { LandingSections } from "./landing-sections";
import { LeadForm, MobileContactBar } from "./lead-form";

const POSTS_PREVIEW = 6;

export const landingKind = (page: LandingPage) => page.kind.code as LandingKind;

/** Breadcrumbs of a landing page: listing, province listing, the page. */
export function landingCrumbs(page: LandingPage) {
  const kind = landingKind(page);
  const crumbs: { name: string; path: string }[] = [{ name: LANDING_LISTING[kind].label, path: landingListingPath(kind) }];
  if (page.province) crumbs.push({ name: page.province.name, path: landingListingPath(kind, page.province.slug) });
  crumbs.push({ name: page.title, path: page.path });
  return crumbs;
}

/** JSON-LD of the page itself: a residence for projects, a real estate agent otherwise. */
function pageLd(page: LandingPage): Record<string, unknown> {
  const kind = landingKind(page);
  const address = page.address || page.ward || page.province
    ? {
        "@type": "PostalAddress",
        streetAddress: page.address ?? undefined,
        addressLocality: page.ward?.name,
        addressRegion: page.province?.name,
        addressCountry: "VN",
      }
    : undefined;
  const geo = page.point ? { "@type": "GeoCoordinates", latitude: page.point.latitude, longitude: page.point.longitude } : undefined;
  return {
    "@context": "https://schema.org",
    "@type": kind === "PROJECT" ? "Residence" : "RealEstateAgent",
    name: page.title,
    url: absoluteUrl(page.path),
    description: page.summary ?? undefined,
    image: page.coverUrl ?? undefined,
    logo: kind === "PROJECT" ? undefined : (page.avatarUrl ?? undefined),
    telephone: page.contactPhone ?? undefined,
    address,
    geo,
  };
}

/** Public landing page (UC-PROJECT-01, UC-PROFILE-03): cover, blocks, posts, contact and form. */
export async function LandingView({ page, mapKey }: { page: LandingPage; mapKey: string | null }) {
  const kind = landingKind(page);
  const live = page.status === "PUBLISHED";
  const [posts, reasons] = await Promise.all([
    page.postCount > 0 ? getLandingPosts(kind, page.publicId, 1, POSTS_PREVIEW) : null,
    getLandingReportReasons().catch(() => []),
  ]);
  const ref = { kind, publicId: page.publicId };
  const map = page.point ? (
    <LandingMap latitude={page.point.latitude} longitude={page.point.longitude} title={page.title} embedKey={mapKey} />
  ) : null;
  const hasMapBlock = page.sections.some((s) => s.type === "MAP");
  const location = [page.address, page.ward?.name, page.province?.name].filter(Boolean).join(", ");
  const postsHeading = kind === "PROJECT" ? "Tin đăng trong dự án" : "Tin đang đăng";

  return (
    <main className="flex-1 pb-24 lg:pb-8">
      <JsonLd data={breadcrumbLd(landingCrumbs(page))} />
      <JsonLd data={pageLd(page)} />
      {live ? <ViewBeacon kind={kind} publicId={page.publicId} /> : null}

      {kind === "PROJECT" ? (
        <ProjectHero page={page} location={location} />
      ) : (
        <ProfileHeader page={page} location={location} />
      )}

      <div className="mx-auto w-full max-w-page px-4 sm:px-6">
        <div className="mt-4">
          <Breadcrumbs items={landingCrumbs(page)} />
        </div>
        {live ? null : (
          <div className="mt-4">
            <Notice>Trang này đã hết hạn hiển thị. Thông tin có thể không còn được cập nhật.</Notice>
          </div>
        )}

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="flex min-w-0 flex-col gap-4">
            {page.project ? <ProjectFacts facts={page.project} /> : null}
            <LandingSections sections={page.sections} pageTitle={page.title} map={map} />
            {map && !hasMapBlock ? (
              <section className="rounded-md border border-border bg-surface p-5 sm:p-6">
                <h2 className="mb-3 text-h2-sm font-bold">Vị trí</h2>
                {map}
              </section>
            ) : null}

            {page.projects.length > 0 ? (
              <section aria-labelledby="projects-heading">
                <h2 id="projects-heading" className="mb-3 text-h2-sm font-bold">
                  Dự án
                </h2>
                <LandingCardGrid cards={page.projects} />
              </section>
            ) : null}

            {posts && posts.data.length > 0 ? (
              <section aria-labelledby="posts-heading">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="posts-heading" className="text-h2-sm font-bold">
                    {postsHeading}
                  </h2>
                  {page.postCount > POSTS_PREVIEW ? (
                    <Link href={`${page.path}/tin-dang`} className="inline-flex min-h-11 items-center gap-1 font-medium text-action-hover hover:underline">
                      Xem tất cả {page.postCount.toLocaleString("vi-VN")} tin
                      <ChevronRight size={18} aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
                <PostGrid posts={posts.data} />
              </section>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <ShareButton title={page.title} path={page.path} />
              {reasons.length > 0 ? (
                <ReportLink publicId={page.publicId} reasons={reasons} targetType="LANDING_PAGE" label="Báo cáo trang có thông tin sai hoặc lừa đảo" />
              ) : null}
            </div>
          </div>

          <aside aria-labelledby="contact-heading" className="hidden rounded-md border border-border bg-surface p-5 lg:sticky lg:top-4 lg:block">
            <h2 id="contact-heading" className="text-h4 font-bold">
              {live ? "Đăng ký tư vấn" : "Liên hệ"}
            </h2>
            <ContactLinks phone={page.contactPhone} zalo={page.zaloPhone} />
            {live ? (
              <div className="mt-4 border-t border-border pt-4">
                <LeadForm page={ref} />
              </div>
            ) : null}
          </aside>
        </div>
      </div>

      {live ? <MobileContactBar page={ref} phone={page.contactPhone} zalo={page.zaloPhone} /> : null}
    </main>
  );
}

function ProjectHero({ page, location }: { page: LandingPage; location: string }) {
  return (
    <section className="relative isolate overflow-hidden bg-brand text-surface">
      {page.coverUrl ? (
        <>
          <Image src={page.coverUrl} alt="" fill priority sizes="100vw" className="-z-20 object-cover" />
          <div className="absolute inset-0 -z-10 bg-hero-overlay" />
        </>
      ) : null}
      <div className="mx-auto max-w-page px-4 pb-12 pt-16 sm:px-6 sm:pb-16 sm:pt-24">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-caption font-bold text-action-hover">
          <Building2 size={16} aria-hidden="true" />
          Dự án{page.project?.status ? ` · ${page.project.status.label}` : ""}
        </p>
        <h1 className="mt-3 max-w-3xl text-h1-sm font-bold sm:text-display-sm">{page.title}</h1>
        {page.summary ? <p className="mt-3 max-w-2xl text-lg">{page.summary}</p> : null}
        {location ? (
          <p className="mt-3 flex items-start gap-1.5">
            <MapPin size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
            {location}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Agent and business pages: cover in normal flow, then avatar or logo and name (no overlap). */
function ProfileHeader({ page, location }: { page: LandingPage; location: string }) {
  return (
    <div className="mx-auto w-full max-w-page px-4 pt-4 sm:px-6">
      <div className="relative aspect-[3/1] overflow-hidden rounded-md bg-action-soft sm:aspect-[4/1]">
        {page.coverUrl ? (
          <Image src={page.coverUrl} alt="" fill priority sizes="1240px" className="object-cover" />
        ) : null}
      </div>
      <section className="relative z-[1] mt-4 flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface p-5">
        <Avatar name={page.title} url={page.avatarUrl} size={80} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-action-hover">{page.kind.label}</p>
          <h1 className="text-h1-sm font-bold">{page.title}</h1>
          {page.summary ? <p className="mt-1 text-text-secondary">{page.summary}</p> : null}
          {location ? (
            <p className="mt-1 flex items-start gap-1.5 text-sm text-text-secondary">
              <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {location}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}

function ProjectFacts({ facts }: { facts: NonNullable<LandingPage["project"]> }) {
  const rows: [string, string][] = [];
  if (facts.investor) rows.push(["Chủ đầu tư", facts.investor]);
  if (facts.priceFrom) rows.push(["Giá từ", formatPrice(facts.priceFrom)]);
  if (facts.scale) rows.push(["Quy mô", facts.scale]);
  if (facts.propertyTypes.length) rows.push(["Loại hình", facts.propertyTypes.map((t) => t.label).join(", ")]);
  if (facts.status) rows.push(["Tình trạng", facts.status.label]);
  if (!rows.length) return null;
  return (
    <section aria-label="Thông tin dự án" className="rounded-md border border-border bg-surface p-5">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-sm bg-surface-muted p-3">
            <dt className="flex items-center gap-1 text-sm text-text-muted">
              <BadgeInfo size={14} aria-hidden="true" />
              {label}
            </dt>
            <dd className={`font-bold ${label === "Giá từ" ? "text-price" : ""}`}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ContactLinks({ phone, zalo }: { phone: string | null; zalo: string | null }) {
  if (!phone && !zalo) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {phone ? (
        <a href={`tel:${phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 font-medium text-surface hover:bg-action-hover">
          <Phone size={18} aria-hidden="true" />
          {phone}
        </a>
      ) : null}
      {zalo ? (
        <a
          href={zaloHref(zalo)}
          target="_blank"
          rel="noopener nofollow"
          className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft"
        >
          <Image src="/brand/icons/zalo.svg" alt="" width={18} height={18} unoptimized />
          Zalo
        </a>
      ) : null}
    </div>
  );
}
