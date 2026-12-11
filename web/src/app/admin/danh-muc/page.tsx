import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { CatalogManager } from "@/features/admin/catalog-manager";
import { CATALOG_KINDS } from "@/features/admin/messages";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminCatalog } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Danh mục" };

/** Catalogs the site is built on (UC-ADMIN-08). Provinces and wards are not edited here. */
export default function CatalogsPage({ searchParams }: PageProps<"/admin/danh-muc">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Danh mục</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Catalog searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Catalog({ searchParams }: Pick<PageProps<"/admin/danh-muc">, "searchParams">) {
  const query = await searchParams;
  const current = CATALOG_KINDS.find((k) => k.slug === query.loai) ?? CATALOG_KINDS[0];
  const items = await withRole("/admin/danh-muc", (token) => getAdminCatalog(token, current.kind));
  if (items === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <nav aria-label="Loại danh mục" className="flex flex-wrap gap-2">
        {CATALOG_KINDS.map((k) => (
          <Link
            key={k.kind}
            href={`/admin/danh-muc?loai=${k.slug}`}
            aria-current={k.kind === current.kind ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm ${
              k.kind === current.kind ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
            }`}
          >
            {k.label}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-text-secondary">
        {current.hint} Tắt một mục: ẩn khỏi form và bộ lọc, trang cũ vẫn mở được. Chỉ xoá được mục chưa dùng.
      </p>
      <CatalogManager key={current.kind} kind={current.kind} items={items} hasSlug={current.kind !== "furniture-categories"} />
    </div>
  );
}
