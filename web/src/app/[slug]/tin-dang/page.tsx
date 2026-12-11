import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { LandingPostsView, landingPostsPage } from "@/features/projects/landing-posts-view";
import { landingMetadata, loadLanding } from "@/features/projects/landing-route";
import { resolvePath } from "@/lib/api/public";

/* All posts of a landing page: /{slug}-da{id}/tin-dang (and -mg, -dn). */

type Props = PageProps<"/[slug]/tin-dang">;

async function load(params: Props["params"]) {
  const { slug } = await params;
  const resolved = await resolvePath(`/${slug}/tin-dang`);
  if (resolved.kind === "redirect" && resolved.location) permanentRedirect(resolved.location);
  if (resolved.kind !== "landing" || resolved.landing?.view !== "posts") notFound();
  const page = await loadLanding(resolved.landing);
  if (!page) notFound();
  return page;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const page = await load(params);
  const number = landingPostsPage(await searchParams);
  const path = `${page.path}/tin-dang`;
  return landingMetadata(page, number > 1 ? `${path}?trang=${number}` : path, ` - Tin đăng${number > 1 ? ` - Trang ${number}` : ""}`);
}

export default function LandingPostsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<main className="mx-auto w-full max-w-page flex-1 px-4 py-6 sm:px-6" aria-busy="true" />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: Props) {
  const page = await load(params);
  return <LandingPostsView page={page} pageNumber={landingPostsPage(await searchParams)} />;
}
