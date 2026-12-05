import { Bath, BedDouble, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { PostSummary } from "@/lib/api/public";
import { formatArea, formatDate, formatPrice } from "@/lib/format/price";
import { FavoriteButton } from "@/features/favorites/favorite-button";
import { VipBadge } from "./vip-badge";

/** Listing card (ui.md "Thẻ tin đăng"): the whole card is one link to the detail page. */
export function PostCard({ post, priority = false }: { post: PostSummary; priority?: boolean }) {
  const unit = post.transactionType.code === "RENT" ? "month" : "total";
  return (
    <article className="relative overflow-hidden rounded-md border border-border bg-surface shadow-card">
      <Link href={post.path} className="group flex h-full flex-col">
        <div className="relative aspect-[4/3] bg-surface-muted">
          {post.coverImageUrl ? (
            <Image
              src={post.coverImageUrl}
              alt={`${post.propertyType.label} ${post.ward.name}, ${post.province.name}`}
              fill
              sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
              className="object-cover"
              priority={priority}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Image src="/brand/nhadepqua_logo.svg" alt="" width={120} height={28} unoptimized className="opacity-30" />
            </div>
          )}
          <div className="absolute left-2 top-2">
            <VipBadge level={post.vipLevel} />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="line-clamp-2 font-medium group-hover:text-action-hover">{post.title}</h3>
          <p className="tabular-nums">
            <span className="text-h4 font-bold text-price">{formatPrice(post.price, unit)}</span>
            <span className="ml-2 text-sm text-text-muted">{formatArea(post.areaM2)}</span>
          </p>
          {post.bedrooms || post.bathrooms ? (
            <p className="flex gap-4 text-sm text-text-secondary">
              {post.bedrooms ? (
                <span className="inline-flex items-center gap-1">
                  <BedDouble size={18} aria-hidden="true" /> {post.bedrooms} PN
                </span>
              ) : null}
              {post.bathrooms ? (
                <span className="inline-flex items-center gap-1">
                  <Bath size={18} aria-hidden="true" /> {post.bathrooms} WC
                </span>
              ) : null}
            </p>
          ) : null}
          <p className="mt-auto flex items-start justify-between gap-2 text-sm text-text-muted">
            <span className="inline-flex items-start gap-1">
              <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              {post.ward.name}, {post.province.name}
            </span>
            <time dateTime={post.bumpedAt ?? post.publishedAt ?? undefined} className="shrink-0">
              {formatDate(post.bumpedAt ?? post.publishedAt)}
            </time>
          </p>
        </div>
      </Link>
      {/* Outside the link: a button inside an <a> is not valid. */}
      <div className="absolute right-2 top-2">
        <FavoriteButton publicId={post.publicId} />
      </div>
    </article>
  );
}

export function PostGrid({ posts }: { posts: PostSummary[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {posts.map((post, index) => (
        <PostCard key={post.id} post={post} priority={index < 2} />
      ))}
    </div>
  );
}
