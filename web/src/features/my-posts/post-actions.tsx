"use client";

import { ArrowUpToLine, CalendarPlus, Crown, Eye, EyeOff, PencilLine, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Pricing } from "@/features/billing/pricing";
import { bff, errorMessage } from "@/lib/api/bff";
import { PaidActionDialog, type PaidKind } from "./paid-action-dialog";
import type { PostStatus } from "./status-tabs";

const action =
  "inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 text-sm font-medium hover:bg-action-soft hover:text-action-hover disabled:opacity-50";

/**
 * Buttons of one row in "Quản lý tin": free actions (UC-POST-04) run at once; paid ones
 * (publish, renew, bump, VIP: UC-POST-01/05/06/07) open a dialog with the price first.
 * The API checks ownership, status and money.
 */
export function PostActions({
  id,
  status,
  title,
  vipLevel,
  pricing,
}: {
  id: string;
  status: PostStatus;
  title: string;
  vipLevel: string;
  pricing: Pricing;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [paid, setPaid] = useState<PaidKind | null>(null);

  async function run(call: () => Promise<{ error?: unknown; response: Response }>) {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const result = await call();
      if (!result.response.ok) setError(errorMessage(result.error));
      else router.refresh();
    } catch {
      setError("Không kết nối được, vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }

  const open = (kind: PaidKind) => {
    setError(null);
    setDone(null);
    setPaid(kind);
  };
  const path = { params: { path: { id } } };
  const showing = status === "PUBLISHED";
  const live = status === "PUBLISHED" || status === "HIDDEN";
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        <Link href={`/quan-ly-tin/${id}`} className={action}>
          <PencilLine size={18} aria-hidden="true" /> Sửa
        </Link>
        {status === "DRAFT" ? (
          <button type="button" className={action} disabled={busy} onClick={() => open("publish")}>
            <Send size={18} aria-hidden="true" /> Đăng tin
          </button>
        ) : null}
        {showing ? (
          <button type="button" className={action} disabled={busy} onClick={() => open("bump")}>
            <ArrowUpToLine size={18} aria-hidden="true" /> Đẩy tin
          </button>
        ) : null}
        {status !== "DRAFT" ? (
          <button type="button" className={action} disabled={busy} onClick={() => open("renew")}>
            <CalendarPlus size={18} aria-hidden="true" /> Gia hạn
          </button>
        ) : null}
        {live ? (
          <button type="button" className={action} disabled={busy} onClick={() => open("vip")}>
            <Crown size={18} aria-hidden="true" /> Đổi VIP
          </button>
        ) : null}
        {showing ? (
          <button type="button" className={action} disabled={busy} onClick={() => run(() => bff.POST("/api/v1/me/posts/{id}/hide", path))}>
            <EyeOff size={18} aria-hidden="true" /> Ẩn
          </button>
        ) : null}
        {status === "HIDDEN" ? (
          <button type="button" className={action} disabled={busy} onClick={() => run(() => bff.POST("/api/v1/me/posts/{id}/show", path))}>
            <Eye size={18} aria-hidden="true" /> Hiện lại
          </button>
        ) : null}
        <button
          type="button"
          className={`${action} text-danger hover:bg-danger-soft hover:text-danger`}
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Xoá tin "${title}"? Tin đã xoá không khôi phục được.`)) {
              void run(() => bff.DELETE("/api/v1/me/posts/{id}", path));
            }
          }}
        >
          <Trash2 size={18} aria-hidden="true" /> Xoá
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-sm text-action-hover">
          {done}
        </p>
      ) : null}
      {paid ? (
        <PaidActionDialog
          postId={id}
          kind={paid}
          currentVip={vipLevel}
          pricing={pricing}
          onClose={() => setPaid(null)}
          onDone={(message) => {
            setPaid(null);
            setDone(message);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
