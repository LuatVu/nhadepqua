import type { Metadata } from "next";
import { Suspense } from "react";
import { Pagination } from "@/components/pagination";
import { LeadFilters, LeadList } from "@/features/my-landing/lead-list";
import { getLeads, getMyLandings, type LeadsParams } from "@/lib/api/me";
import { withSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Khách đăng ký" };

const PAGE_SIZE = 30;
const STATUSES = ["NEW", "CONTACTED", "CLOSED"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function LeadsPage({ searchParams }: PageProps<"/khach-dang-ky">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Khách đăng ký</h1>
      <p className="mt-1 text-text-secondary">Người để lại thông tin trên landing page của bạn. Chỉ bạn xem được danh sách này.</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Leads searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Leads({ searchParams }: Pick<PageProps<"/khach-dang-ky">, "searchParams">) {
  const query = await searchParams;
  const one = (key: string) => {
    const value = query[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const landingPageId = UUID.test(one("trang-landing") ?? "") ? one("trang-landing") : undefined;
  const status = STATUSES.find((s) => s === one("trang-thai"));
  const page = Math.max(1, Math.min(500, Number(one("trang")) || 1));
  const params: LeadsParams = { landingPageId, status, page, pageSize: PAGE_SIZE };
  const [leads, pages] = await withSession("/khach-dang-ky", (token) => Promise.all([getLeads(token, params), getMyLandings(token)]));
  const hrefFor = (p: number) => {
    const search = new URLSearchParams();
    if (landingPageId) search.set("trang-landing", landingPageId);
    if (status) search.set("trang-thai", status);
    if (p > 1) search.set("trang", String(p));
    const text = search.toString();
    return text ? `/khach-dang-ky?${text}` : "/khach-dang-ky";
  };
  return (
    <div className="mt-6 flex flex-col gap-4">
      <LeadFilters pages={pages.map((p) => ({ id: p.id, title: p.title }))} landingPageId={landingPageId ?? ""} status={status ?? ""} />
      <LeadList leads={leads.data} total={leads.meta.total} />
      <Pagination page={page} totalPages={Math.ceil(leads.meta.total / PAGE_SIZE)} hrefFor={hrefFor} />
    </div>
  );
}
