import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pagination } from "@/components/pagination";
import { DesignGrid } from "@/features/designs/design-card";
import { SavedTabs } from "@/features/favorites/saved-tabs";
import { getDesignFavorites } from "@/lib/api/me";
import { withSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Mẫu nhà đã lưu" };

/** Saved designs (UC-DESIGN-09). */
export default function SavedDesignsPage({ searchParams }: PageProps<"/tin-da-luu/mau-nha">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Đã lưu</h1>
      <SavedTabs current="/tin-da-luu/mau-nha" />
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Saved searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Saved({ searchParams }: Pick<PageProps<"/tin-da-luu/mau-nha">, "searchParams">) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.trang) || 1);
  const result = await withSession("/tin-da-luu/mau-nha", (token) => getDesignFavorites(token, page));
  if (result.meta.total === 0) {
    return (
      <div className="mt-6 rounded-md border border-border bg-surface p-8 text-center">
        <p className="font-medium">Bạn chưa lưu mẫu nhà nào.</p>
        <p className="mt-1 text-text-secondary">Bấm biểu tượng trái tim trên mẫu nhà để lưu lại xem sau.</p>
        <Link href="/mau-nha" className="mt-3 inline-block text-action-hover underline">
          Xem mẫu nhà
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-6">
      <p className="mb-4 text-text-secondary">{result.meta.total} mẫu đang hiển thị. Mẫu đã bị ẩn hoặc gỡ không còn ở đây.</p>
      <DesignGrid designs={result.data} />
      <Pagination
        page={page}
        totalPages={Math.ceil(result.meta.total / result.meta.pageSize)}
        hrefFor={(p) => (p > 1 ? `/tin-da-luu/mau-nha?trang=${p}` : "/tin-da-luu/mau-nha")}
      />
    </div>
  );
}
