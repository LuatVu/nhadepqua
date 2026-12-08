import { House, Plus, UserRoundPen } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { buttonPrimary, buttonSecondary } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { NOT_DESIGNER } from "@/features/my-designs/messages";
import { DesignStatusBadge } from "@/features/my-designs/status-badge";
import { getMyDesigns } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDate } from "@/lib/format/price";

export const metadata: Metadata = { title: "Mẫu nhà của tôi" };

const PAGE_SIZE = 20;

/** The designer's designs (UC-DESIGN-05): every status, newest change first. */
export default function MyDesignsPage({ searchParams }: PageProps<"/thiet-ke">) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1-sm font-bold">Mẫu nhà của tôi</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/thiet-ke/ho-so" className={buttonSecondary}>
            <UserRoundPen size={20} aria-hidden="true" />
            Hồ sơ nhà thiết kế
          </Link>
          <Link href="/thiet-ke/mau-moi" className={buttonPrimary}>
            <Plus size={20} aria-hidden="true" />
            Đăng mẫu mới
          </Link>
        </div>
      </div>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <MyDesigns searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MyDesigns({ searchParams }: Pick<PageProps<"/thiet-ke">, "searchParams">) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.trang) || 1);
  const list = await withRole("/thiet-ke", (token) => getMyDesigns(token, { page, pageSize: PAGE_SIZE }));
  if (list === "forbidden") return <div className="mt-6"><Forbidden text={NOT_DESIGNER} /></div>;

  if (list.meta.total === 0) {
    return (
      <div className="mt-6 rounded-md border border-border bg-surface p-8 text-center">
        <p className="font-medium">Bạn chưa có mẫu nhà nào.</p>
        <p className="mt-1 text-text-secondary">Đăng mẫu đầu tiên: điền thông tin, thêm ảnh render và bản vẽ, rồi gửi duyệt.</p>
        <Link href="/thiet-ke/mau-moi" className="mt-3 inline-block text-action-hover underline">
          Đăng mẫu mới
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-6">
      <ul className="flex flex-col gap-3">
        {list.data.map((design) => (
          <li key={design.id} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-3 sm:flex-row sm:p-4">
            <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-sm bg-action-soft sm:w-44">
              {design.coverUrl ? (
                <Image src={design.coverUrl} alt="" fill sizes="176px" className="object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center text-brand">
                  <House size={40} strokeWidth={1.5} aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <DesignStatusBadge status={design.status} label={design.statusLabel} />
                <span className="text-sm text-text-secondary">Mã MD{design.publicId}</span>
              </div>
              <h2 className="font-medium">
                <Link href={`/thiet-ke/${design.id}`} className="hover:text-action-hover hover:underline">
                  {design.title}
                </Link>
              </h2>
              <p className="text-sm text-text-secondary">
                {design.renderCount} ảnh render · {design.drawingCount} bản vẽ · {design.downloadCount} lượt tải · Sửa{" "}
                {formatDate(design.updatedAt)}
              </p>
              {design.status === "REJECTED" && design.reviewNote ? (
                <p className="text-sm text-danger">Lý do từ chối: {design.reviewNote}</p>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-4 text-sm font-medium">
                <Link href={`/thiet-ke/${design.id}`} className="text-action-hover hover:underline">
                  Sửa mẫu
                </Link>
                {design.status === "APPROVED" ? (
                  <Link href={design.path} className="text-action-hover hover:underline">
                    Xem trên trang
                  </Link>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <Pagination
        page={page}
        totalPages={Math.ceil(list.meta.total / PAGE_SIZE)}
        hrefFor={(p) => (p > 1 ? `/thiet-ke?trang=${p}` : "/thiet-ke")}
      />
    </div>
  );
}
