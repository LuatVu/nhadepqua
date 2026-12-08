import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { Pagination } from "@/components/pagination";
import { ReviewActions } from "@/features/admin/review-actions";
import { formatCost, formatLot } from "@/features/designs/design-format";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { DesignStatusBadge } from "@/features/my-designs/status-badge";
import { getReviewDesign, getReviewQueue, type MyDesignDetail, type ReviewQueueParams } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime } from "@/lib/format/money";

export const metadata: Metadata = { title: "Duyệt mẫu nhà" };

const TABS: { slug: string; label: string; status: NonNullable<ReviewQueueParams["status"]> }[] = [
  { slug: "", label: "Chờ duyệt", status: "PENDING_REVIEW" },
  { slug: "da-duyet", label: "Đã duyệt", status: "APPROVED" },
  { slug: "tu-choi", label: "Từ chối", status: "REJECTED" },
];
const PAGE_SIZE = 30;

/** Review queue (UC-DESIGN-06): oldest waiting first; approve, reject or take down. */
export default function ReviewPage({ searchParams }: PageProps<"/admin/duyet-mau">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Duyệt mẫu nhà</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Review searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Review({ searchParams }: Pick<PageProps<"/admin/duyet-mau">, "searchParams">) {
  const query = await searchParams;
  const tab = TABS.find((t) => t.slug === query["trang-thai"]) ?? TABS[0]!;
  const page = Math.max(1, Number(query.trang) || 1);
  const selectedId = typeof query.id === "string" ? query.id : null;
  const result = await withRole("/admin/duyet-mau", (token) =>
    Promise.all([
      getReviewQueue(token, { status: tab.status, page, pageSize: PAGE_SIZE }),
      selectedId ? getReviewDesign(token, selectedId) : Promise.resolve(null),
    ]),
  );
  if (result === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const [queue, selected] = result;
  const href = (params: { slug?: string; page?: number; id?: string }) => {
    const search = new URLSearchParams();
    const slug = params.slug ?? tab.slug;
    if (slug) search.set("trang-thai", slug);
    if (params.page && params.page > 1) search.set("trang", String(params.page));
    if (params.id) search.set("id", params.id);
    const text = search.toString();
    return text ? `/admin/duyet-mau?${text}` : "/admin/duyet-mau";
  };

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)] xl:items-start">
      <section aria-label="Hàng chờ" className="rounded-md border border-border bg-surface">
        <nav aria-label="Trạng thái" className="flex gap-1 border-b border-border p-2">
          {TABS.map((t) => (
            <Link
              key={t.slug}
              href={href({ slug: t.slug, page: 1 })}
              aria-current={t.slug === tab.slug ? "page" : undefined}
              className={`inline-flex min-h-10 items-center rounded-sm px-3 text-sm ${t.slug === tab.slug ? "bg-action-soft font-medium text-action-hover" : "hover:bg-surface-muted"}`}
            >
              {t.label}
              {t.slug === tab.slug ? ` (${queue.meta.total})` : ""}
            </Link>
          ))}
        </nav>
        {queue.data.length === 0 ? <p className="p-4 text-text-secondary">Không có mẫu nào.</p> : null}
        <ul className="divide-y divide-border">
          {queue.data.map((item) => (
            <li key={item.id}>
              <Link
                href={href({ page, id: item.id })}
                aria-current={item.id === selectedId ? "true" : undefined}
                className={`flex gap-3 p-3 ${item.id === selectedId ? "bg-action-soft" : "hover:bg-surface-muted"}`}
              >
                <span className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-sm bg-surface-muted">
                  {item.coverUrl ? <Image src={item.coverUrl} alt="" fill sizes="80px" className="object-cover" /> : null}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="line-clamp-2 font-medium">{item.title}</span>
                  <span className="text-sm text-text-muted">
                    {item.designer.displayName}
                    {item.submittedAt ? ` · gửi ${formatDateTime(item.submittedAt)}` : ""}
                  </span>
                  {item.resubmitted ? <span className="text-caption font-bold text-vip-gold-text">Gửi lại sau khi sửa</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="px-3 pb-3">
          <Pagination page={page} totalPages={Math.ceil(queue.meta.total / PAGE_SIZE)} hrefFor={(p) => href({ page: p })} />
        </div>
      </section>

      {selected ? (
        <ReviewDetail design={selected} />
      ) : (
        <p className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">
          {selectedId ? "Không tìm thấy mẫu này." : "Chọn một mẫu trong danh sách để xem và duyệt."}
        </p>
      )}
    </div>
  );
}

function ReviewDetail({ design }: { design: MyDesignDetail }) {
  const renders = design.media.filter((m) => m.kind === "RENDER");
  const drawings = design.media.filter((m) => m.kind === "DRAWING");
  const hotspots = renders.reduce((sum, r) => sum + r.hotspots.length, 0);
  const notReady = design.media.filter((m) => m.processingStatus !== "READY").length;
  const cost = formatCost(design.estCostMin, design.estCostMax);
  const facts = [
    `${renders.length} ảnh render, ${hotspots} điểm nội thất`,
    `${drawings.length} bản vẽ${notReady ? `, ${notReady} tệp chưa xử lý xong` : ", đủ bản xem trước"}`,
    [formatLot(design.lotWidthM, design.lotLengthM), `${design.floors} tầng`, design.bedrooms ? `${design.bedrooms} phòng ngủ` : null]
      .filter(Boolean)
      .join(" · "),
    cost ? `Chi phí xây ước tính ${cost}` : null,
    design.reviewNote ? `Ghi chú duyệt lần trước: ${design.reviewNote}` : null,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <section aria-labelledby="review-title" className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <DesignStatusBadge status={design.status} label={design.statusLabel} />
            <span className="text-sm text-text-muted">Mã MD{design.publicId}</span>
          </div>
          <h2 id="review-title" className="mt-1 text-h4 font-bold">
            {design.title}
          </h2>
          <p className="text-sm text-text-muted">
            {design.designer.displayName}
            {design.submittedAt ? ` · gửi ${formatDateTime(design.submittedAt)}` : ""}
          </p>
        </div>
        {design.status === "APPROVED" ? (
          <Link href={design.path} target="_blank" className="text-sm font-medium text-action-hover hover:underline">
            Xem như khách
          </Link>
        ) : null}
      </div>

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {renders.slice(0, 8).map((media) => (
          <li key={media.id} className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface-muted">
            {media.url ? <Image src={media.url} alt={media.title ?? ""} fill sizes="220px" className="object-cover" /> : null}
          </li>
        ))}
      </ul>
      {drawings.some((d) => d.previewUrls.length > 0) ? (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {drawings.flatMap((d) =>
            d.previewUrls.map((url, page) => (
              <li key={url} className="relative aspect-[3/4] overflow-hidden rounded-sm border border-border">
                <Image src={url} alt={`${d.title ?? "Bản vẽ"}, trang ${page + 1}`} fill sizes="140px" className="object-contain" />
              </li>
            )),
          )}
        </ul>
      ) : null}

      <ul className="list-disc pl-5 text-sm text-text-secondary">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-action-hover">Mô tả</summary>
        {design.summary ? <p className="mt-2 font-medium">{design.summary}</p> : null}
        <p className="mt-2 whitespace-pre-line">{design.description}</p>
      </details>

      <ReviewActions key={design.id} designId={design.id} status={design.status} />
    </section>
  );
}
