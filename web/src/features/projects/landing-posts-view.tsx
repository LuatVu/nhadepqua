import { Breadcrumbs } from "@/components/breadcrumbs";
import { Pagination } from "@/components/pagination";
import { PostGrid } from "@/components/post-card";
import { getLandingPosts, type LandingPage } from "@/lib/api/public";
import { JsonLd, breadcrumbLd } from "@/lib/seo/json-ld";
import { PAGE_PARAM } from "@/lib/seo/listing-url";
import { landingListingPage } from "./landing-listing-view";
import { landingCrumbs, landingKind } from "./landing-view";

const PAGE_SIZE = 24;
export const landingPostsPage = landingListingPage;

/** Every post of a project (attached posts) or of an agent or business (their posts). */
export async function LandingPostsView({ page, pageNumber }: { page: LandingPage; pageNumber: number }) {
  const posts = await getLandingPosts(landingKind(page), page.publicId, pageNumber, PAGE_SIZE);
  const path = `${page.path}/tin-dang`;
  const crumbs = [...landingCrumbs(page), { name: "Tin đăng", path }];
  const totalPages = Math.ceil(posts.meta.total / PAGE_SIZE);
  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6">
      <JsonLd data={breadcrumbLd(crumbs)} />
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-3 text-h1-sm font-bold">
        {landingKind(page) === "PROJECT" ? `Tin đăng trong dự án ${page.title}` : `Tin đăng của ${page.title}`}
      </h1>
      <p className="mt-1 text-text-secondary">{posts.meta.total.toLocaleString("vi-VN")} tin</p>
      <div className="mt-5">
        {posts.data.length > 0 ? <PostGrid posts={posts.data} /> : <p className="text-text-secondary">Chưa có tin đăng.</p>}
      </div>
      <Pagination page={pageNumber} totalPages={totalPages} hrefFor={(p) => (p === 1 ? path : `${path}?${PAGE_PARAM}=${p}`)} />
    </main>
  );
}
