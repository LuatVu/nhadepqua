import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { buttonPrimary, inputClass } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { ProductForm } from "@/features/admin/product-form";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminProduct, getAdminProducts } from "@/lib/api/me";
import { getDesignOptions } from "@/lib/api/public";
import { withRole } from "@/lib/auth/role-page";
import { formatPrice } from "@/lib/format/price";

export const metadata: Metadata = { title: "Sản phẩm nội thất" };

const PAGE_SIZE = 30;

/** Furniture catalogue (UC-AFF-01): products with buy links, used by furniture points. */
export default function ProductsPage({ searchParams }: PageProps<"/admin/san-pham">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: Pick<PageProps<"/admin/san-pham">, "searchParams">) {
  const query = await searchParams;
  const q = typeof query.q === "string" ? query.q.trim() : "";
  const page = Math.max(1, Number(query.trang) || 1);
  const selectedId = typeof query.id === "string" ? query.id : null;
  const creating = Boolean(query.moi);
  const [result, options] = await Promise.all([
    withRole("/admin/san-pham", (token) =>
      Promise.all([
        getAdminProducts(token, { q: q || undefined, page, pageSize: PAGE_SIZE }),
        selectedId ? getAdminProduct(token, selectedId) : Promise.resolve(null),
      ]),
    ),
    getDesignOptions(),
  ]);
  if (result === "forbidden") return <Forbidden text={NOT_ADMIN} />;
  const [list, selected] = result;
  const href = (params: { page?: number; id?: string }) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (params.page && params.page > 1) search.set("trang", String(params.page));
    if (params.id) search.set("id", params.id);
    const text = search.toString();
    return text ? `/admin/san-pham?${text}` : "/admin/san-pham";
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-h1-sm font-bold">Sản phẩm nội thất ({list.meta.total})</h1>
        <form method="get" action="/admin/san-pham" className="relative">
          <Search size={18} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input name="q" defaultValue={q} aria-label="Tìm sản phẩm" placeholder="Tìm tên, thương hiệu" className={`${inputClass} w-64 pl-9`} />
        </form>
        <Link href="/admin/san-pham?moi=1" className={buttonPrimary}>
          <Plus size={20} aria-hidden="true" />
          Thêm sản phẩm
        </Link>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_440px] xl:items-start">
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-text-secondary">
              <tr>
                <th className="px-3 py-2 font-medium">Sản phẩm</th>
                <th className="px-3 py-2 font-medium">Loại</th>
                <th className="px-3 py-2 font-medium">Link</th>
                <th className="px-3 py-2 font-medium">Giá tham khảo</th>
                <th className="px-3 py-2 font-medium">Dùng trong</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.data.map((product) => (
                <tr key={product.id} className={product.id === selectedId ? "bg-action-soft" : undefined}>
                  <td className="px-3 py-2">
                    <Link href={href({ page, id: product.id })} className="flex items-center gap-3 hover:text-action-hover">
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-sm bg-surface-muted">
                        {product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="40px" className="object-cover" /> : null}
                      </span>
                      <span className="flex flex-col">
                        <span className="font-medium">{product.name}</span>
                        <span className="text-text-muted">
                          {[product.brand, product.status === "DISCONTINUED" ? "Ngừng bán" : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-3 py-2">{product.category.label}</td>
                  <td className="px-3 py-2">
                    {product.links.map((l) => l.merchantLabel).join(", ") || "Chưa có"}
                    {product.links.some((l) => l.status !== "OK") ? <span className="ml-1 text-danger">(có link lỗi)</span> : null}
                  </td>
                  <td className="px-3 py-2 tabular-nums">{product.refPrice ? formatPrice(product.refPrice) : "–"}</td>
                  <td className="px-3 py-2 tabular-nums">{product.hotspotCount} điểm</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.data.length === 0 ? <p className="p-4 text-text-secondary">Không có sản phẩm nào.</p> : null}
          <div className="px-3 pb-3">
            <Pagination page={page} totalPages={Math.ceil(list.meta.total / PAGE_SIZE)} hrefFor={(p) => href({ page: p })} />
          </div>
        </div>

        {selected || creating ? (
          <ProductForm
            key={selected?.id ?? "new"}
            product={selected}
            categories={options.furnitureCategories}
            merchants={options.merchants}
          />
        ) : (
          <p className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">
            {selectedId ? "Không tìm thấy sản phẩm này." : "Chọn một sản phẩm để sửa, hoặc thêm sản phẩm mới."}
          </p>
        )}
      </div>
    </div>
  );
}
