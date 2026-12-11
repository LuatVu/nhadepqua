import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { inputClass } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { DeleteRedirect, RedirectForm, SeoPageEditor } from "@/features/admin/seo-editor";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getSeoPages, getSeoRedirects } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime } from "@/lib/format/money";

export const metadata: Metadata = { title: "Nội dung SEO" };

const TABS = [
  { slug: "", label: "Trang danh sách" },
  { slug: "chuyen-huong", label: "Chuyển hướng" },
];
const one = (value: string | string[] | undefined) => (typeof value === "string" && value ? value : undefined);

/** Texts of listing pages and redirects (UC-ADMIN-06). */
export default function SeoPage({ searchParams }: PageProps<"/admin/seo">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Nội dung SEO</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Seo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Seo({ searchParams }: Pick<PageProps<"/admin/seo">, "searchParams">) {
  const query = await searchParams;
  const tab = TABS.find((t) => t.slug === (one(query.tab) ?? "")) ?? TABS[0]!;
  const q = one(query.q);
  const page = Math.max(1, Number(one(query.trang)) || 1);
  const redirects = tab.slug === "chuyen-huong";
  const result = await withRole("/admin/seo", async (token) =>
    redirects
      ? { kind: "redirects" as const, ...(await getSeoRedirects(token, q, page)) }
      : { kind: "pages" as const, ...(await getSeoPages(token, q, page)) },
  );
  if (result === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const href = (p: number) => {
    const search = new URLSearchParams();
    if (tab.slug) search.set("tab", tab.slug);
    if (q) search.set("q", q);
    if (p > 1) search.set("trang", String(p));
    const text = search.toString();
    return text ? `/admin/seo?${text}` : "/admin/seo";
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <nav aria-label="Mục SEO" className="flex gap-2">
        {TABS.map((t) => (
          <Link
            key={t.slug}
            href={t.slug ? `/admin/seo?tab=${t.slug}` : "/admin/seo"}
            aria-current={t.slug === tab.slug ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm ${
              t.slug === tab.slug ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {redirects ? <RedirectForm /> : <SeoPageEditor key={one(query.path)} initialPath={one(query.path)} />}

      <form className="flex gap-2">
        {tab.slug ? <input type="hidden" name="tab" value={tab.slug} /> : null}
        <input name="q" defaultValue={q} aria-label="Tìm đường dẫn" placeholder="Tìm đường dẫn" className={`${inputClass} max-w-md`} />
        <button className="min-h-11 rounded-sm border border-action-border px-4 text-action-hover">Tìm</button>
      </form>

      {result.kind === "redirects" ? (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-surface-muted text-left text-text-secondary">
              <tr>
                <th className="px-3 py-2 font-medium">Từ</th>
                <th className="px-3 py-2 font-medium">Đến</th>
                <th className="px-3 py-2 font-medium">Kiểu</th>
                <th className="px-3 py-2 font-medium">Lượt</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {result.data.map((r) => (
                <tr key={r.fromPath} className="border-t border-border">
                  <td className="break-all px-3 py-2">{r.fromPath}</td>
                  <td className="break-all px-3 py-2">{r.toPath ?? "—"}</td>
                  <td className="px-3 py-2">{r.statusCode}</td>
                  <td className="px-3 py-2 tabular-nums">{r.hits}</td>
                  <td className="px-3 py-2 text-right">
                    <DeleteRedirect fromPath={r.fromPath} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.data.length === 0 ? <p className="p-6 text-center text-text-secondary">Chưa có chuyển hướng nào.</p> : null}
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-md border border-border bg-surface">
          {result.data.map((p) => (
            <li key={p.path} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <span>
                <Link href={`/admin/seo?path=${encodeURIComponent(p.path)}`} className="font-medium text-action-hover hover:underline">
                  {p.path}
                </Link>
                <span className="block text-text-secondary">
                  {[p.metaTitle ? "tiêu đề" : null, p.intro ? "giới thiệu" : null].filter(Boolean).join(", ") || "mô tả"} riêng
                  {p.updatedAt ? ` · ${p.updatedBy ?? ""} ${formatDateTime(p.updatedAt)}` : ""}
                </span>
              </span>
            </li>
          ))}
          {result.data.length === 0 ? <li className="p-6 text-center text-text-secondary">Chưa có trang nào được viết nội dung riêng.</li> : null}
        </ul>
      )}
      <Pagination page={page} totalPages={Math.ceil(result.meta.total / result.meta.pageSize)} hrefFor={href} />
    </div>
  );
}
