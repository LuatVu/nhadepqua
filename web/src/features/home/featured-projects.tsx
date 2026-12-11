import Link from "next/link";
import { connection } from "next/server";
import { getFeaturedProjects } from "@/lib/api/public";
import { LandingCardGrid } from "../projects/landing-card";

/** "Dự án nổi bật": recently published project pages with a cover. */
export async function FeaturedProjects() {
  await connection();
  const projects = await getFeaturedProjects(6).catch((error: unknown) => {
    console.error("featured projects unavailable", error);
    return [];
  });
  if (projects.length === 0) return null;
  return (
    <section aria-labelledby="projects-heading" className="mx-auto max-w-page px-4 pt-12 sm:px-6">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id="projects-heading" className="text-h2-sm font-bold sm:text-h2">
          Dự án nổi bật
        </h2>
        <Link href="/du-an" className="font-medium text-action-hover hover:underline">
          Xem tất cả
        </Link>
      </div>
      <LandingCardGrid cards={projects} />
    </section>
  );
}
