import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { Pagination } from "@/components/pagination";
import { ResolveReport } from "@/features/admin/resolve-report";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminReports, type AdminReportsParams } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime } from "@/lib/format/money";

export const metadata: Metadata = { title: "Báo cáo vi phạm" };

const TABS: { slug: string; label: string; status: NonNullable<AdminReportsParams["status"]> }[] = [
  { slug: "", label: "Đang mở", status: "OPEN" },
  { slug: "da-go", label: "Đã gỡ", status: "RESOLVED" },
  { slug: "bo-qua", label: "Đã bỏ qua", status: "DISMISSED" },
];
const PAGE_SIZE = 20;

/** Reports on designs (UC-DESIGN-13), oldest open first. */
export default function ReportsPage({ searchParams }: PageProps<"/admin/bao-cao">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Báo cáo vi phạm</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Reports({ searchParams }: Pick<PageProps<"/admin/bao-cao">, "searchParams">) {
  const query = await searchParams;
  const tab = TABS.find((t) => t.slug === query["trang-thai"]) ?? TABS[0]!;
  const page = Math.max(1, Number(query.trang) || 1);
  const list = await withRole("/admin/bao-cao", (token) => getAdminReports(token, { status: tab.status, page, pageSize: PAGE_SIZE }));
  if (list === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const href = (slug: string, p = 1) => {
    const search = new URLSearchParams();
    if (slug) search.set("trang-thai", slug);
    if (p > 1) search.set("trang", String(p));
    const text = search.toString();
    return text ? `/admin/bao-cao?${text}` : "/admin/bao-cao";
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <nav aria-label="Trạng thái" className="flex gap-2">
        {TABS.map((t) => (
          <Link
            key={t.slug}
            href={href(t.slug)}
            aria-current={t.slug === tab.slug ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm ${
              t.slug === tab.slug ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
            }`}
          >
            {t.label}
            {t.slug === tab.slug ? ` (${list.meta.total})` : ""}
          </Link>
        ))}
      </nav>
      {list.data.length === 0 ? <p className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">Không có báo cáo nào.</p> : null}
      <ul className="flex flex-col gap-3">
        {list.data.map((report) => (
          <li key={report.id} className="grid gap-4 rounded-md border border-border bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="flex flex-col gap-1">
              <p className="text-sm text-text-muted">
                {formatDateTime(report.createdAt)} · {report.reporterName ?? "Người dùng"}
                {report.openReportsOnTarget > 1 ? ` · ${report.openReportsOnTarget} báo cáo đang mở trên nội dung này` : ""}
              </p>
              <p className="font-medium">
                {["APPROVED", "PUBLISHED", "EXPIRED"].includes(report.target.status) ? (
                  <Link href={report.target.path} target="_blank" className="text-action-hover hover:underline">
                    {report.target.title}
                  </Link>
                ) : (
                  report.target.title
                )}{" "}
                <span className="text-sm font-normal text-text-muted">
                  ({report.target.type === "LANDING_PAGE" ? `Landing page ${report.target.publicId}` : `MD${report.target.publicId}`})
                </span>
              </p>
              <p>
                <span className="rounded-full bg-danger-soft px-2.5 py-0.5 text-caption font-bold text-danger">{report.reason.label}</span>
              </p>
              {report.detail ? <p className="whitespace-pre-line text-sm text-text-secondary">{report.detail}</p> : null}
              {report.resolutionNote ? (
                <p className="text-sm text-text-secondary">
                  Xử lý {report.handledAt ? formatDateTime(report.handledAt) : ""}: {report.resolutionNote}
                </p>
              ) : null}
            </div>
            {report.status === "OPEN" ? <ResolveReport reportId={report.id} takeDownLabel={report.target.type === "LANDING_PAGE" ? "Gỡ trang" : "Gỡ mẫu"} /> : null}
          </li>
        ))}
      </ul>
      <Pagination page={page} totalPages={Math.ceil(list.meta.total / PAGE_SIZE)} hrefFor={(p) => href(tab.slug, p)} />
    </div>
  );
}
