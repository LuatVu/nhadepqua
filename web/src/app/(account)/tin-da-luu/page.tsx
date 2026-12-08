import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pagination } from "@/components/pagination";
import { PostGrid } from "@/components/post-card";
import { SavedTabs } from "@/features/favorites/saved-tabs";
import { getFavorites } from "@/lib/api/me";
import { withSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Đã lưu" };

export default function SavedPostsPage({ searchParams }: PageProps<"/tin-da-luu">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Đã lưu</h1>
      <SavedTabs current="/tin-da-luu" />
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Saved searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Saved({ searchParams }: Pick<PageProps<"/tin-da-luu">, "searchParams">) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.trang) || 1);
  const result = await withSession("/tin-da-luu", (token) => getFavorites(token, page));
  if (result.meta.total === 0) {
    return (
      <div className="mt-6 rounded-md border border-border bg-surface p-8 text-center">
        <p className="font-medium">Bạn chưa lưu tin nào.</p>
        <p className="mt-1 text-text-secondary">Bấm biểu tượng trái tim trên tin đăng để lưu lại xem sau.</p>
        <Link href="/mua-ban-nha-dat" className="mt-3 inline-block text-action-hover underline">
          Xem tin mua bán
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-6">
      <p className="mb-4 text-text-secondary">{result.meta.total} tin đang hiển thị. Tin đã hết hạn hoặc bị gỡ không còn ở đây.</p>
      <PostGrid posts={result.data} />
      <Pagination
        page={page}
        totalPages={Math.ceil(result.meta.total / result.meta.pageSize)}
        hrefFor={(p) => (p > 1 ? `/tin-da-luu?trang=${p}` : "/tin-da-luu")}
      />
    </div>
  );
}
