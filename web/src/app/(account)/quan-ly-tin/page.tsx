import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Notice, buttonPrimary } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { PostActions } from "@/features/my-posts/post-actions";
import { STATUS_TABS, tabFor, type PostStatus } from "@/features/my-posts/status-tabs";
import { VipBadge } from "@/components/vip-badge";
import type { Pricing } from "@/features/billing/pricing";
import { getMyPosts, getQuota, getWallet, type MyPostSummary } from "@/lib/api/me";
import { getPostFees } from "@/lib/api/public";
import { formatVnd } from "@/lib/format/money";
import { withSession } from "@/lib/auth/session";
import { formatArea, formatDate, formatPrice } from "@/lib/format/price";

export const metadata: Metadata = { title: "Quản lý tin" };

const PAGE_SIZE = 20;

export default function MyPostsPage({ searchParams }: PageProps<"/quan-ly-tin">) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1-sm font-bold">Quản lý tin</h1>
        <Link href="/dang-tin" className={buttonPrimary}>
          Đăng tin mới
        </Link>
      </div>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <MyPosts searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MyPosts({ searchParams }: Pick<PageProps<"/quan-ly-tin">, "searchParams">) {
  const query = await searchParams;
  const tab = tabFor(query["trang-thai"]);
  const page = Math.max(1, Number(query.trang) || 1);
  const [[list, quota, wallet], fees] = await Promise.all([
    withSession("/quan-ly-tin", (token) =>
      Promise.all([getMyPosts(token, { status: tab.status, page, pageSize: PAGE_SIZE }), getQuota(token), getWallet(token)]),
    ),
    getPostFees(),
  ]);
  const pricing: Pricing = {
    fees,
    quota,
    spendable: wallet.spendable,
    mainBalance: wallet.mainBalance,
    isFrozen: wallet.isFrozen,
  };
  const free = quota.find((q) => q.isFree && q.vipLevel.code === "NORMAL");
  const paidQuota = quota.filter((q) => !q.isFree && q.remaining > 0);
  const hrefFor = (slug: string, p = 1) => {
    const params = new URLSearchParams();
    if (slug) params.set("trang-thai", slug);
    if (p > 1) params.set("trang", String(p));
    const qs = params.toString();
    return qs ? `/quan-ly-tin?${qs}` : "/quan-ly-tin";
  };
  const totalAll = Object.values(list.counts).reduce((a, b) => a + b, 0);

  return (
    <div className="mt-4 flex flex-col gap-4">
      {query["da-dang"] ? <Notice tone="success">Đã đăng tin. Tin hiển thị ngay trên trang.</Notice> : null}
      {free ? (
        <p className="text-text-secondary">
          Lượt đăng tin thường miễn phí tháng này: <strong className="text-text">{free.remaining}</strong>/{free.total}
          {" "}(làm mới ngày 1 hằng tháng).
        </p>
      ) : null}
      <p className="text-text-secondary">
        Số dư ví: <strong className="tabular-nums text-text">{formatVnd(wallet.spendable)}</strong>
        {paidQuota.length ? (
          <>
            {" · Lượt gói: "}
            {paidQuota.map((q) => `${q.remaining} ${q.vipLevel.label}`).join(", ")}
          </>
        ) : null}
        {" · "}
        <Link href="/vi-tien" className="text-action-hover underline">
          Nạp tiền
        </Link>
        {" · "}
        <Link href="/goi-dang-tin" className="text-action-hover underline">
          Mua gói
        </Link>
      </p>
      <nav aria-label="Lọc theo trạng thái" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {STATUS_TABS.map((t) => (
            <li key={t.slug}>
              <Link
                href={hrefFor(t.slug)}
                aria-current={t.slug === tab.slug ? "page" : undefined}
                className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-full border px-4 text-sm ${
                  t.slug === tab.slug ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
                }`}
              >
                {t.label} ({t.status ? list.counts[t.status] : totalAll})
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {list.data.length === 0 ? (
        <div className="rounded-md border border-border bg-surface p-8 text-center">
          <p className="font-medium">{tab.status ? "Không có tin nào ở mục này." : "Bạn chưa có tin đăng nào."}</p>
          <Link href="/dang-tin" className="mt-3 inline-block text-action-hover underline">
            Đăng tin đầu tiên
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.data.map((post) => (
            <MyPostRow key={post.id} post={post} pricing={pricing} />
          ))}
        </ul>
      )}
      <Pagination page={page} totalPages={Math.ceil(list.meta.total / PAGE_SIZE)} hrefFor={(p) => hrefFor(tab.slug, p)} />
    </div>
  );
}

const STATUS_STYLE: Record<PostStatus, string> = {
  PUBLISHED: "bg-action-soft text-action-hover",
  DRAFT: "bg-surface-muted text-text-secondary",
  HIDDEN: "bg-surface-muted text-text-secondary",
  EXPIRED: "bg-danger-soft text-danger",
};

function MyPostRow({ post, pricing }: { post: MyPostSummary; pricing: Pricing }) {
  const status = post.status.code as PostStatus;
  const isPublic = status === "PUBLISHED" || status === "EXPIRED";
  return (
    <li className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 sm:flex-row sm:p-4">
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-sm bg-surface-muted sm:w-44">
        {post.coverImageUrl ? (
          <Image src={post.coverImageUrl} alt="" fill sizes="176px" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-text-secondary">Chưa có ảnh</div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${STATUS_STYLE[status]}`}>{post.status.label}</span>
          <VipBadge level={post.vipLevel} />
          <span className="text-sm text-text-secondary">Mã tin {post.publicId}</span>
        </div>
        <h2 className="font-medium">
          {isPublic ? (
            <Link href={post.path} className="hover:text-action-hover hover:underline">
              {post.title}
            </Link>
          ) : (
            post.title
          )}
        </h2>
        <p className="tabular-nums">
          <span className="font-bold text-price">{formatPrice(post.price, post.transactionType.code === "RENT" ? "month" : "total")}</span>
          <span className="ml-2 text-sm text-text-secondary">{formatArea(post.areaM2)}</span>
        </p>
        <p className="text-sm text-text-secondary">
          {post.propertyType.label} · {post.ward.name}, {post.province.name}
        </p>
        <p className="text-sm text-text-secondary">
          {post.publishedAt ? `Đăng ${formatDate(post.publishedAt)}` : `Tạo ${formatDate(post.createdAt)}`}
          {post.expiresAt ? ` · Hết hạn ${formatDate(post.expiresAt)}` : ""}
          {` · ${post.imageCount} ảnh · ${post.favoriteCount} lượt lưu`}
        </p>
        <div className="mt-1">
          <PostActions id={post.id} status={status} title={post.title} vipLevel={post.vipLevel.code} pricing={pricing} />
        </div>
      </div>
    </li>
  );
}
