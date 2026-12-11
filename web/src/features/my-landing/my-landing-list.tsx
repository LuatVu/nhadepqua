"use client";

import { Building2, Eye, Pencil, RefreshCw, Send, Trash2, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Notice, buttonDanger, buttonSecondary } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatDate } from "@/lib/format/price";
import { LandingPayDialog, type LandingFee } from "./landing-pay-dialog";

type Page = Schemas["MyLandingSummaryDto"];

const STATUS_TONE: Record<string, string> = {
  DRAFT: "bg-surface-muted text-text-secondary",
  PUBLISHED: "bg-action-soft text-action-hover",
  EXPIRED: "bg-highlight-soft text-text",
  REMOVED: "bg-danger-soft text-danger",
};

/** "Landing page của tôi" (UC-PROJECT-03): status, views, requests, publish, renew, delete. */
export function MyLandingList({ pages, fees, spendable }: { pages: Page[]; fees: LandingFee[]; spendable: number }) {
  const router = useRouter();
  const [paying, setPaying] = useState<{ page: Page; action: "publish" | "renew" } | null>(null);
  const [deleting, setDeleting] = useState<Page | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  if (pages.length === 0) {
    return (
      <div className="mt-6 rounded-md border border-border bg-surface p-8 text-center">
        <Building2 size={48} strokeWidth={1.25} aria-hidden="true" className="mx-auto text-brand" />
        <p className="mt-3 text-text-secondary">Bạn chưa có landing page nào.</p>
        <FeeList fees={fees} />
        <Link href="/landing-page/moi" className="mt-4 hidden min-h-11 items-center font-medium text-action-hover hover:underline lg:inline-flex">
          Tạo trang đầu tiên
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-6 flex flex-col gap-3">
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <ul className="flex flex-col gap-3">
        {pages.map((page) => {
          const status = page.status.code;
          return (
            <li key={page.id} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4 sm:flex-row">
              <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-sm bg-action-soft sm:w-48">
                {page.coverUrl ? <Image src={page.coverUrl} alt="" fill sizes="192px" className="object-cover" /> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${STATUS_TONE[status] ?? STATUS_TONE.DRAFT}`}>{page.status.label}</span>
                  <span className="text-sm text-text-secondary">{page.kind.label}</span>
                </div>
                <h2 className="font-bold">
                  {status === "PUBLISHED" || status === "EXPIRED" ? (
                    <Link href={page.path} target="_blank" className="hover:text-action-hover">
                      {page.title}
                    </Link>
                  ) : (
                    page.title
                  )}
                </h2>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary">
                  <span className="inline-flex items-center gap-1">
                    <Eye size={16} aria-hidden="true" />
                    {page.viewCount.toLocaleString("vi-VN")} lượt xem
                  </span>
                  <Link href={`/khach-dang-ky?trang-landing=${page.id}`} className="inline-flex items-center gap-1 hover:text-action-hover">
                    <Users size={16} aria-hidden="true" />
                    {page.leadCount.toLocaleString("vi-VN")} khách đăng ký
                    {page.newLeadCount > 0 ? <strong className="text-danger">({page.newLeadCount} mới)</strong> : null}
                  </Link>
                  {page.expiresAt && status !== "DRAFT" ? <span>Hết hạn {formatDate(page.expiresAt)}</span> : null}
                </p>
                {status === "REMOVED" && page.removalNote ? <p className="text-sm text-danger">Lý do gỡ: {page.removalNote}</p> : null}
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  {status !== "REMOVED" ? (
                    <Link href={`/landing-page/${page.id}`} className={`${buttonSecondary} hidden lg:inline-flex`}>
                      <Pencil size={18} aria-hidden="true" />
                      Sửa
                    </Link>
                  ) : null}
                  {status === "DRAFT" ? (
                    <button type="button" onClick={() => setPaying({ page, action: "publish" })} className={buttonSecondary}>
                      <Send size={18} aria-hidden="true" />
                      Xuất bản
                    </button>
                  ) : null}
                  {status === "PUBLISHED" || status === "EXPIRED" ? (
                    <button type="button" onClick={() => setPaying({ page, action: "renew" })} className={buttonSecondary}>
                      <RefreshCw size={18} aria-hidden="true" />
                      Gia hạn
                    </button>
                  ) : null}
                  <button type="button" onClick={() => setDeleting(page)} className={buttonSecondary}>
                    <Trash2 size={18} aria-hidden="true" />
                    Xoá
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {paying ? (
        <LandingPayDialog
          id={paying.page.id}
          action={paying.action}
          fee={fees.find((f) => f.kind.code === paying.page.kind.code)}
          spendable={spendable}
          onClose={() => setPaying(null)}
          onDone={(text) => {
            setPaying(null);
            setMessage({ tone: "success", text });
            router.refresh();
          }}
        />
      ) : null}
      {deleting ? (
        <DeleteDialog
          page={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            setDeleting(null);
            setMessage({ tone: "success", text: "Đã xoá trang." });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function FeeList({ fees }: { fees: LandingFee[] }) {
  return (
    <ul className="mx-auto mt-4 flex max-w-md flex-col gap-1 text-left text-sm text-text-secondary">
      {fees.map((fee) => (
        <li key={fee.kind.code} className="flex justify-between gap-4">
          <span>{fee.kind.label}</span>
          <span className="tabular-nums">
            {fee.publishAmount != null ? `${fee.publishAmount.toLocaleString("vi-VN")} đ / ${fee.publishDays ?? "?"} ngày` : "Chưa áp dụng"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function DeleteDialog({ page, onClose, onDone }: { page: Page; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function confirm() {
    setBusy(true);
    const result = await bff.DELETE("/api/v1/me/landing-pages/{id}", { params: { path: { id: page.id } } }).catch(() => null);
    setBusy(false);
    if (!result?.response.ok) {
      setError(errorMessage(result?.error));
      return;
    }
    onDone();
  }
  return (
    <Dialog title="Xoá trang" onClose={onClose}>
      <p>
        Xoá <strong>{page.title}</strong>? Đường dẫn trang sẽ không còn truy cập được. Phí đã trả không được hoàn lại. Danh sách khách đăng ký được giữ 30 ngày.
      </p>
      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonSecondary}>
          Huỷ
        </button>
        <button type="button" onClick={() => void confirm()} disabled={busy} className={buttonDanger}>
          {busy ? "Đang xoá..." : "Xoá trang"}
        </button>
      </div>
    </Dialog>
  );
}
