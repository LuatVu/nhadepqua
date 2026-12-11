"use client";

import { Download, Phone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatDateTime } from "@/lib/format/money";

type Lead = Schemas["LeadDto"];
type Status = NonNullable<Schemas["UpdateLeadBody"]["status"]>;

const STATUSES: { code: Status; label: string }[] = [
  { code: "NEW", label: "Mới" },
  { code: "CONTACTED", label: "Đã liên hệ" },
  { code: "CLOSED", label: "Bỏ qua" },
];

/** Filters by page and status (links, so the list stays a server page), and the CSV export. */
export function LeadFilters({ pages, landingPageId, status }: { pages: { id: string; title: string }[]; landingPageId: string; status: string }) {
  const router = useRouter();
  const go = (nextPage: string, nextStatus: string) => {
    const search = new URLSearchParams();
    if (nextPage) search.set("trang-landing", nextPage);
    if (nextStatus) search.set("trang-thai", nextStatus);
    const text = search.toString();
    router.push(text ? `/khach-dang-ky?${text}` : "/khach-dang-ky");
  };
  const exportHref = `/api/bff/me/leads/export${landingPageId ? `?landingPageId=${landingPageId}` : ""}`;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
        Trang
        <select value={landingPageId} onChange={(e) => go(e.target.value, status)} className={`${inputClass} w-72`}>
          <option value="">Tất cả trang</option>
          {pages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
        Trạng thái
        <select value={status} onChange={(e) => go(landingPageId, e.target.value)} className={`${inputClass} w-44`}>
          <option value="">Tất cả</option>
          {STATUSES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <a
        href={exportHref}
        download
        className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft"
      >
        <Download size={18} aria-hidden="true" />
        Xuất CSV
      </a>
    </div>
  );
}

export function LeadList({ leads, total }: { leads: Lead[]; total: number }) {
  if (leads.length === 0) {
    return <p className="rounded-md border border-border bg-surface p-6 text-text-secondary">Chưa có khách đăng ký nào.</p>;
  }
  return (
    <>
      <p className="text-sm text-text-secondary">{total.toLocaleString("vi-VN")} khách</p>
      <ul className="flex flex-col gap-3">
        {leads.map((lead) => (
          <LeadRow key={lead.id} lead={lead} />
        ))}
      </ul>
    </>
  );
}

function LeadRow({ lead }: { lead: Lead }) {
  const router = useRouter();
  const [note, setNote] = useState(lead.ownerNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(body: Schemas["UpdateLeadBody"]) {
    setBusy(true);
    setError(null);
    const result = await bff.PATCH("/api/v1/me/leads/{id}", { params: { path: { id: lead.id } }, body }).catch(() => null);
    setBusy(false);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    router.refresh();
  }

  const isNew = lead.status.code === "NEW";
  return (
    <li className={`rounded-md border bg-surface p-4 ${isNew ? "border-action-border" : "border-border"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold">
            {lead.fullName}
            {isNew ? <span className="ml-2 rounded-full bg-danger px-2 text-caption font-bold text-surface">Mới</span> : null}
          </p>
          <p className="text-sm text-text-secondary">
            {lead.need ? `${lead.need.label} · ` : ""}
            <Link href={lead.landingPage.path} target="_blank" className="hover:text-action-hover">
              {lead.landingPage.title}
            </Link>{" "}
            · {formatDateTime(lead.lastSubmittedAt)}
            {lead.submitCount > 1 ? ` · gửi ${lead.submitCount} lần` : ""}
          </p>
          {lead.message ? <p className="mt-2 whitespace-pre-line">{lead.message}</p> : null}
        </div>
        <a href={`tel:${lead.phone}`} className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 font-medium text-surface hover:bg-action-hover">
          <Phone size={18} aria-hidden="true" />
          {lead.phone}
        </a>
      </div>
      <div className="mt-3 flex flex-wrap items-start gap-2">
        <select
          aria-label="Trạng thái xử lý"
          value={lead.status.code}
          disabled={busy}
          onChange={(e) => void save({ status: e.target.value as Status })}
          className={`${inputClass} w-40`}
        >
          {STATUSES.map((s) => (
            <option key={s.code} value={s.code}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          aria-label="Ghi chú riêng"
          placeholder="Ghi chú riêng (chỉ bạn thấy)"
          value={note}
          maxLength={1000}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => (note !== (lead.ownerNote ?? "") ? void save({ ownerNote: note }) : undefined)}
          className={`${inputClass} min-w-60 flex-1`}
        />
      </div>
      {error ? (
        <div className="mt-2">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
    </li>
  );
}
