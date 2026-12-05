import Link from "next/link";
import { connection } from "next/server";
import { PostGrid } from "@/components/post-card";
import { getFeaturedPosts } from "@/lib/api/public";

export async function FeaturedPosts() {
  await connection();
  const posts = await getFeaturedPosts(8);
  if (posts.length === 0) return null;
  return (
    <section aria-labelledby="featured-heading" className="mx-auto max-w-page px-4 pt-12 sm:px-6">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id="featured-heading" className="text-h2-sm font-bold sm:text-h2">
          Tin nổi bật
        </h2>
        <Link href="/mua-ban-nha-dat" className="font-medium text-action-hover hover:underline">
          Xem tất cả
        </Link>
      </div>
      <PostGrid posts={posts} />
    </section>
  );
}
