import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ListingView, listingSearch } from "@/features/listing/listing-view";
import { parseListingParams } from "@/features/listing/listing-params";
import { DesignListingView, designListingSearch } from "@/features/designs/design-listing-view";
import { parseDesignParams } from "@/features/designs/design-listing-params";
import { DesignView } from "@/features/designs/design-view";
import { DesignerView } from "@/features/designs/designer-view";
import {
  DesignerListingView,
  designerListingSearch,
  parseDesignerListingParams,
} from "@/features/designs/designer-listing-view";
import { PostView } from "@/features/posts/post-view";
import {
  LandingListingView,
  landingListingPage,
  landingListingSearch,
} from "@/features/projects/landing-listing-view";
import { LandingView } from "@/features/projects/landing-view";
import { landingMetadata, loadLanding } from "@/features/projects/landing-route";
import { getDesign, getDesigner, getPost, resolvePath, searchDesigners, searchDesigns, searchLandings, searchPosts } from "@/lib/api/public";

/*
 * Every flat public URL at the root (T19): listing pages /mua-ban-..., design listings
 * /mau-..., the designer listing /nha-thiet-ke, landing listings /du-an[-...], /moi-gioi[-...], /doanh-nghiep[-...], and object pages
 * /{slug}-pr{id} (post), -md{id} (design), -tk{id} (designer), -da/-mg/-dn{id} (landing pages).
 * proxy.ts has already answered 301/404/410; this renders the 200 cases.
 * params are awaited inside <Suspense> so the shell prerenders without the backend.
 */

type Props = PageProps<"/[slug]">;

async function load(slugPromise: Props["params"]) {
  const { slug } = await slugPromise;
  const path = `/${slug}`;
  const resolved = await resolvePath(path);
  if (resolved.kind === "redirect" && resolved.location) permanentRedirect(resolved.location);
  if (resolved.kind === "listing" && resolved.listing) {
    return { kind: "listing" as const, path, listing: resolved.listing };
  }
  if (resolved.kind === "post" && resolved.post) {
    const post = await getPost(resolved.post.publicId);
    if (post) return { kind: "post" as const, path, post };
  }
  if (resolved.kind === "design-listing" && resolved.designListing) {
    return { kind: "design-listing" as const, path, designListing: resolved.designListing };
  }
  if (resolved.kind === "design" && resolved.design) {
    const design = await getDesign(resolved.design.publicId);
    if (design) return { kind: "design" as const, path, design };
  }
  if (resolved.kind === "landing-listing" && resolved.landingListing) {
    return { kind: "landing-listing" as const, path, landingListing: resolved.landingListing };
  }
  if (resolved.kind === "landing" && resolved.landing?.view === "page") {
    const landing = await loadLanding(resolved.landing);
    if (landing) return { kind: "landing" as const, path, landing };
  }
  if (resolved.kind === "designer-listing" && resolved.designerListing) {
    return { kind: "designer-listing" as const, path, designerListing: resolved.designerListing };
  }
  if (resolved.kind === "designer" && resolved.designer) {
    const designer = await getDesigner(resolved.designer.publicId);
    if (designer) return { kind: "designer" as const, path, designer };
  }
  notFound();
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const page = await load(params);
  if (page.kind === "post") {
    const { post } = page;
    const cover = post.images[0]?.url;
    return {
      title: post.title,
      description: post.description.replace(/\s+/g, " ").slice(0, 160),
      alternates: { canonical: post.path },
      robots: post.status === "EXPIRED" ? { index: false, follow: true } : undefined,
      openGraph: { type: "article", url: post.path, title: post.title, images: cover ? [cover] : undefined },
    };
  }

  if (page.kind === "landing") return landingMetadata(page.landing, page.landing.path);
  if (page.kind === "landing-listing") {
    const { landingListing, path } = page;
    const pageNumber = landingListingPage(await searchParams);
    const { meta } = await searchLandings(landingListingSearch(landingListing, pageNumber));
    const title = pageNumber > 1 ? `${landingListing.title} - Trang ${pageNumber}` : landingListing.title;
    return {
      title,
      description: landingListing.description,
      alternates: { canonical: pageNumber > 1 ? `${path}?trang=${pageNumber}` : path },
      robots: meta.total < landingListing.indexMin ? { index: false, follow: true } : undefined,
      openGraph: { type: "website", url: path, title },
    };
  }

  if (page.kind === "designer-listing") {
    const { designerListing, path } = page;
    const query = parseDesignerListingParams(await searchParams);
    const { meta } = await searchDesigners(designerListingSearch(query));
    const thin = meta.total < designerListing.indexMin;
    const title = query.page > 1 ? `${designerListing.title} - Trang ${query.page}` : designerListing.title;
    return {
      title,
      description: designerListing.description,
      alternates: { canonical: query.hasFilters ? path : query.page > 1 ? `${path}?trang=${query.page}` : path },
      robots: query.hasFilters || thin ? { index: false, follow: true } : undefined,
      openGraph: { type: "website", url: path, title },
    };
  }

  if (page.kind === "design") {
    const { design } = page;
    return {
      title: design.title,
      description: (design.summary ?? design.description).replace(/\s+/g, " ").slice(0, 160),
      alternates: { canonical: design.path },
      openGraph: { type: "article", url: design.path, title: design.title, images: design.coverUrl ? [design.coverUrl] : undefined },
    };
  }
  if (page.kind === "designer") {
    const { designer } = page;
    const filtered = parseDesignParams(await searchParams).hasFilters;
    return {
      title: `${designer.displayName} - Nhà thiết kế`,
      description: (designer.bio ?? `Mẫu nhà của ${designer.displayName}, tải bản vẽ miễn phí.`).replace(/\s+/g, " ").slice(0, 160),
      alternates: { canonical: designer.path },
      robots: filtered ? { index: false, follow: true } : undefined,
      openGraph: { type: "profile", url: designer.path, title: designer.displayName, images: designer.coverUrl ? [designer.coverUrl] : undefined },
    };
  }
  if (page.kind === "design-listing") {
    const { designListing, path } = page;
    const query = parseDesignParams(await searchParams);
    const { meta } = await searchDesigns(designListingSearch(designListing, query));
    const thin = meta.total < designListing.indexMinDesigns;
    const title = query.page > 1 ? `${designListing.title} - Trang ${query.page}` : designListing.title;
    const filtered = query.hasFilters;
    return {
      title,
      description: designListing.description,
      alternates: { canonical: filtered ? path : query.page > 1 ? `${path}?trang=${query.page}` : path },
      robots: filtered || thin ? { index: false, follow: true } : undefined,
      openGraph: { type: "website", url: path, title },
    };
  }

  const { listing, path } = page;
  const query = parseListingParams(await searchParams);
  const { meta } = await searchPosts(listingSearch(listing, query));
  const thin = meta.total < listing.indexMinPosts;
  const title = query.page > 1 ? `${listing.title} - Trang ${query.page}` : listing.title;
  return {
    title,
    description: listing.description,
    // Filtered views point to the plain listing; plain pages (and their ?trang=N) to themselves.
    alternates: {
      canonical: query.hasFilters ? path : query.page > 1 ? `${path}?trang=${query.page}` : path,
    },
    robots: query.hasFilters || thin ? { index: false, follow: true } : undefined,
    openGraph: { type: "website", url: path, title },
  };
}

export default function SlugPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SlugContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SlugContent({ params, searchParams }: Props) {
  const page = await load(params);
  if (page.kind === "post") return <PostView post={page.post} />;
  if (page.kind === "design") return <DesignView design={page.design} />;
  if (page.kind === "landing") return <LandingView page={page.landing} mapKey={process.env.GOOGLE_MAPS_EMBED_KEY || null} />;
  if (page.kind === "landing-listing") {
    return <LandingListingView listing={page.landingListing} path={page.path} page={landingListingPage(await searchParams)} />;
  }
  if (page.kind === "designer-listing") {
    return <DesignerListingView listing={page.designerListing} path={page.path} params={parseDesignerListingParams(await searchParams)} />;
  }
  if (page.kind === "designer") return <DesignerView designer={page.designer} params={parseDesignParams(await searchParams)} />;
  if (page.kind === "design-listing") {
    return <DesignListingView listing={page.designListing} path={page.path} params={parseDesignParams(await searchParams)} />;
  }
  const query = parseListingParams(await searchParams);
  return <ListingView listing={page.listing} path={page.path} params={query} />;
}

function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6" aria-busy="true">
      <div className="h-4 w-64 rounded-sm bg-surface-muted" />
      <div className="mt-4 h-10 w-3/4 rounded-sm bg-surface-muted" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-[4/3] rounded-md bg-surface-muted" />
        ))}
      </div>
    </main>
  );
}
