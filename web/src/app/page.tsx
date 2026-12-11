import type { Metadata } from "next";
import { Suspense } from "react";
import { FeaturedPosts } from "@/features/home/featured-posts";
import { FeaturedProjects } from "@/features/home/featured-projects";
import { Hero } from "@/features/home/hero";
import { ProvinceLinks } from "@/features/home/province-links";
import { JsonLd, siteUrl } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function HomePage() {
  const site = siteUrl();
  return (
    <main className="flex-1">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": `${site}/#organization`,
              name: "Nhà Đẹp Quá",
              url: site,
              logo: `${site}/brand/nhadepqua_logo.svg`,
            },
            {
              "@type": "WebSite",
              "@id": `${site}/#website`,
              name: "Nhà Đẹp Quá",
              url: site,
              inLanguage: "vi",
              publisher: { "@id": `${site}/#organization` },
              potentialAction: {
                "@type": "SearchAction",
                target: `${site}/mua-ban-nha-dat?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            },
          ],
        }}
      />
      <Hero />
      <Suspense fallback={<SectionSkeleton />}>
        <FeaturedPosts />
      </Suspense>
      <Suspense fallback={null}>
        <FeaturedProjects />
      </Suspense>
      <Suspense fallback={<SectionSkeleton />}>
        <ProvinceLinks />
      </Suspense>
    </main>
  );
}

function SectionSkeleton() {
  return (
    <div className="mx-auto max-w-page px-4 pt-12 sm:px-6" aria-hidden="true">
      <div className="mb-5 h-8 w-48 rounded-sm bg-surface-muted" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="aspect-[4/3] rounded-md bg-surface-muted" />
        ))}
      </div>
    </div>
  );
}
