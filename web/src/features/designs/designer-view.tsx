import { BadgeCheck, Building2, Clock, Globe, Mail, MapPin, Navigation, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { ShareButton } from "@/components/share-button";
import { searchDesigns, type DesignerProfile } from "@/lib/api/public";
import { JsonLd, absoluteUrl, breadcrumbLd } from "@/lib/seo/json-ld";
import { DesignGrid } from "./design-card";
import { DESIGN_PAGE_SIZE, designQuery, type DesignListingParams } from "./design-listing-params";
import { Avatar } from "./design-view";

const zaloHref = (phone: string) => `https://zalo.me/${phone.replace(/\D/g, "")}`;
const mapsHref = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const websiteLabel = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** Designer page (UC-DESIGN-07): cover, introduction, team photos, contacts, designs. */
export async function DesignerView({ designer, params }: { designer: DesignerProfile; params: DesignListingParams }) {
  const designs = await searchDesigns({
    designer: designer.publicId,
    houseType: params.houseType,
    page: params.page,
    pageSize: DESIGN_PAGE_SIZE,
  });
  const totalPages = Math.ceil(designs.meta.total / DESIGN_PAGE_SIZE);
  const crumbs = [
    { name: "Mẫu nhà", path: "/mau-nha" },
    { name: designer.displayName, path: designer.path },
  ];
  const areas = designer.serviceProvinces.map((p) => p.name).join(", ");
  const facts: [string, string][] = [
    ["Mẫu nhà", designer.designCount.toLocaleString("vi-VN")],
    ["Lượt tải bản vẽ", designer.downloadCount.toLocaleString("vi-VN")],
    ...(designer.foundedYear ? [["Thành lập", String(designer.foundedYear)] as [string, string]] : []),
    ...(designer.teamSize ? [["Thành viên", designer.teamSize.toLocaleString("vi-VN")] as [string, string]] : []),
  ];

  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(crumbs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfessionalService",
          name: designer.displayName,
          url: absoluteUrl(designer.path),
          description: designer.bio ?? undefined,
          image: designer.coverUrl ?? designer.avatarUrl ?? undefined,
          logo: designer.avatarUrl ?? undefined,
          telephone: designer.contactPhone ?? undefined,
          email: designer.contactEmail ?? undefined,
          sameAs: designer.website ? [designer.website] : undefined,
          foundingDate: designer.foundedYear ? String(designer.foundedYear) : undefined,
          address: designer.offices.map((office) => ({ "@type": "PostalAddress", streetAddress: office, addressCountry: "VN" })),
          areaServed: designer.serviceProvinces.map((p) => p.name),
          openingHours: designer.workingHours ?? undefined,
        }}
      />
      <Breadcrumbs items={crumbs} />

      {/* Cover in normal flow (no overlap with the title, v16 of the mockup). */}
      <div className="relative mt-3 aspect-[3/1] overflow-hidden rounded-md bg-action-soft sm:aspect-[4/1]">
        {designer.coverUrl ? (
          <Image src={designer.coverUrl} alt={`Đội ngũ ${designer.displayName}`} fill priority sizes="1240px" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-brand">
            <Building2 size={72} strokeWidth={1.25} aria-hidden="true" />
          </div>
        )}
      </div>

      <section className="mt-4 flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface p-5">
        <Avatar name={designer.displayName} url={designer.avatarUrl} size={72} />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-h1-sm font-bold">
            {designer.displayName}
            {designer.verified ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-action-soft px-2.5 py-0.5 text-caption font-bold text-action-hover">
                <BadgeCheck size={16} aria-hidden="true" />
                Đã xác thực
              </span>
            ) : null}
          </h1>
          <p className="mt-1 text-text-secondary">
            Nhà thiết kế
            {designer.houseTypeCounts.length > 0 ? ` · ${designer.houseTypeCounts.map((t) => t.label).join(", ")}` : ""}
            {areas ? ` · ${areas}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {designer.contactPhone ? (
            <a
              href={`tel:${designer.contactPhone}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 font-medium text-surface hover:bg-action-hover"
            >
              <Phone size={20} aria-hidden="true" />
              {designer.contactPhone}
            </a>
          ) : null}
          {designer.zaloPhone ? (
            <a
              href={zaloHref(designer.zaloPhone)}
              target="_blank"
              rel="noopener nofollow"
              className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft"
            >
              <Image src="/brand/icons/zalo.svg" alt="" width={20} height={20} unoptimized />
              Nhắn Zalo
            </a>
          ) : null}
          <ShareButton title={designer.displayName} path={designer.path} />
        </div>
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="flex flex-col gap-4">
          <section aria-labelledby="intro-heading" className="rounded-md border border-border bg-surface p-6">
            <h2 id="intro-heading" className="text-h4 font-bold">
              Giới thiệu
            </h2>
            {designer.bio ? <p className="mt-2 whitespace-pre-line leading-relaxed text-text-secondary">{designer.bio}</p> : null}
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map(([label, value]) => (
                <div key={label} className="rounded-sm bg-surface-muted p-3">
                  <dt className="text-sm text-text-muted">{label}</dt>
                  <dd className="text-h4 font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          {designer.gallery.length > 0 ? (
            <section aria-labelledby="team-heading" className="rounded-md border border-border bg-surface p-6">
              <h2 id="team-heading" className="text-h4 font-bold">
                Đội ngũ và văn phòng
              </h2>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {designer.gallery.map((photo) => (
                  <li key={photo.id}>
                    <figure className="flex flex-col gap-1.5">
                      <div className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface-muted">
                        <Image src={photo.url} alt={photo.caption ?? `Ảnh ${designer.displayName}`} fill sizes="260px" className="object-cover" />
                      </div>
                      {photo.caption ? <figcaption className="text-sm text-text-secondary">{photo.caption}</figcaption> : null}
                    </figure>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside aria-labelledby="contact-heading" className="rounded-md border border-border bg-surface p-5 lg:sticky lg:top-4">
          <h2 id="contact-heading" className="text-h4 font-bold">
            Thông tin liên hệ
          </h2>
          <dl className="mt-3 flex flex-col divide-y divide-border">
            {designer.contactPhone ? (
              <ContactRow icon={<Phone size={20} aria-hidden="true" />} label="Hotline">
                <a href={`tel:${designer.contactPhone}`} className="text-action-hover hover:underline">
                  {designer.contactPhone}
                </a>
              </ContactRow>
            ) : null}
            {designer.zaloPhone ? (
              <ContactRow icon={<Image src="/brand/icons/zalo.svg" alt="" width={20} height={20} unoptimized />} label="Zalo">
                <a href={zaloHref(designer.zaloPhone)} target="_blank" rel="noopener nofollow" className="text-action-hover hover:underline">
                  {designer.zaloPhone}
                </a>
              </ContactRow>
            ) : null}
            {designer.contactEmail ? (
              <ContactRow icon={<Mail size={20} aria-hidden="true" />} label="Email">
                <a href={`mailto:${designer.contactEmail}`} className="break-all text-action-hover hover:underline">
                  {designer.contactEmail}
                </a>
              </ContactRow>
            ) : null}
            {designer.website ? (
              <ContactRow icon={<Globe size={20} aria-hidden="true" />} label="Website">
                <a href={designer.website} target="_blank" rel="noopener nofollow" className="break-all text-action-hover hover:underline">
                  {websiteLabel(designer.website)}
                </a>
              </ContactRow>
            ) : null}
            {designer.offices.length > 0 ? (
              <ContactRow icon={<MapPin size={20} aria-hidden="true" />} label="Văn phòng">
                <ul className="flex flex-col gap-1.5">
                  {designer.offices.map((office) => (
                    <li key={office}>
                      {office}{" "}
                      <a
                        href={mapsHref(office)}
                        target="_blank"
                        rel="noopener nofollow"
                        className="inline-flex items-center gap-1 text-sm text-action-hover hover:underline"
                      >
                        <Navigation size={14} aria-hidden="true" />
                        Chỉ đường
                      </a>
                    </li>
                  ))}
                </ul>
              </ContactRow>
            ) : null}
            {designer.workingHours ? (
              <ContactRow icon={<Clock size={20} aria-hidden="true" />} label="Giờ làm việc">
                {designer.workingHours}
              </ContactRow>
            ) : null}
          </dl>
        </aside>
      </div>

      <section aria-labelledby="designs-heading" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="designs-heading" className="text-h2-sm font-bold">
            Mẫu nhà của {designer.displayName}
          </h2>
          {designer.houseTypeCounts.length > 1 ? (
            <nav aria-label="Lọc theo kiểu nhà" className="flex flex-wrap gap-2">
              <TypeChip href={designer.path} active={!params.houseType}>
                Tất cả ({designer.designCount})
              </TypeChip>
              {designer.houseTypeCounts.map((type) => (
                <TypeChip key={type.code} href={`${designer.path}${designQuery({ houseType: type.code })}`} active={params.houseType === type.code}>
                  {type.label} ({type.count})
                </TypeChip>
              ))}
            </nav>
          ) : null}
        </div>
        <div className="mt-4">
          {designs.data.length > 0 ? (
            <DesignGrid designs={designs.data} />
          ) : (
            <p className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">Chưa có mẫu nhà nào.</p>
          )}
          <Pagination
            page={params.page}
            totalPages={totalPages}
            hrefFor={(page) => `${designer.path}${designQuery({ houseType: params.houseType, page })}`}
          />
        </div>
        <p className="mt-6 text-center">
          <Link href="/mau-nha" className="text-action-hover hover:underline">
            Xem mẫu nhà của các nhà thiết kế khác
          </Link>
        </p>
      </section>
    </main>
  );
}

function ContactRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 py-3">
      <span className="mt-0.5 shrink-0 text-text-muted">{icon}</span>
      <div className="min-w-0">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd>{children}</dd>
      </div>
    </div>
  );
}

function TypeChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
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
