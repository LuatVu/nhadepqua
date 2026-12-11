import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { getPropertyTypes } from "@/lib/api/public";
import { listingPath } from "@/lib/seo/listing-url";
import { ACCOUNT_LINKS, NAV_GROUPS } from "./nav-links";

/** Property types linked under "Nhà đất", in catalog order. */
const FOOTER_PROPERTY_TYPES = 4;

const linkClass = "flex min-h-10 items-center hover:text-action-hover sm:min-h-0";

export function SiteFooter() {
  const [, projects, design] = NAV_GROUPS;
  return (
    <footer className="mt-14 border-t border-border bg-surface text-text-secondary">
      <div className="mx-auto grid max-w-page grid-cols-2 gap-x-4 gap-y-6 px-4 pt-8 pb-4 sm:px-6 sm:pt-10 lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))] lg:gap-8">
        <div className="col-span-2 flex flex-col gap-3 lg:col-span-1">
          <Image src="/brand/nhadepqua_logo.svg" alt="Nhà Đẹp Quá" width={140} height={33} unoptimized />
          <p className="text-sm">Mua bán, cho thuê nhà đất, dự án và mẫu thiết kế nhà trên toàn quốc.</p>
        </div>
        <FooterColumn title="Nhà đất">
          <li><Link href={listingPath({ tx: "SELL" })} className={linkClass}>Nhà đất bán</Link></li>
          <li><Link href={listingPath({ tx: "RENT" })} className={linkClass}>Nhà đất cho thuê</Link></li>
          <Suspense>
            <PropertyTypeLinks />
          </Suspense>
        </FooterColumn>
        <FooterColumn title={projects.label}>
          {projects.items.map((item) => (
            <li key={item.href}><Link href={item.href} className={linkClass}>{item.label}</Link></li>
          ))}
        </FooterColumn>
        <FooterColumn title={design.label}>
          {design.items.map((item) => (
            <li key={item.href}><Link href={item.href} className={linkClass}>{item.label}</Link></li>
          ))}
        </FooterColumn>
        <FooterColumn title="Dành cho bạn">
          {ACCOUNT_LINKS.map((item) => (
            <li key={item.href}><Link href={item.href} className={linkClass} prefetch={false}>{item.label}</Link></li>
          ))}
        </FooterColumn>
      </div>
      <p className="mx-auto max-w-page border-t border-border px-4 py-4 text-sm text-text-muted sm:px-6">© Nhà Đẹp Quá</p>
    </footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-1 font-medium text-text sm:mb-3">{title}</h2>
      <ul className="flex flex-col text-sm sm:gap-2.5">{children}</ul>
    </nav>
  );
}

async function PropertyTypeLinks() {
  const types = (await getPropertyTypes()).slice(0, FOOTER_PROPERTY_TYPES);
  return types.map((type) => (
    <li key={type.code}>
      <Link href={listingPath({ tx: "SELL", typeSlug: type.slug })} className={linkClass}>
        {type.label}
      </Link>
    </li>
  ));
}
