import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ListingView, listingSearch } from "@/features/listing/listing-view";
import { parseListingParams } from "@/features/listing/listing-params";
import { PostView } from "@/features/posts/post-view";
import { getPost, resolvePath, searchPosts } from "@/lib/api/public";

/*
 * Every flat public URL at the root (T19): listing pages /mua-ban-... and object pages
 * /{slug}-pr{id}. proxy.ts has already answered 301/404/410; this renders the 200 cases.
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

  const { listing, path } = page;
  const query = parseListingParams(await searchParams);
  const { meta } = await searchPosts(listingSearch(listing, query));
  const thin = meta.total < listing.indexMinPosts;
  const title = query.page > 1 ? `${listing.h1} - Trang ${query.page}` : listing.h1;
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
