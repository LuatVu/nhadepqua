"use client";

import { Eye, EyeOff, PencilLine, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { bff, errorMessage } from "@/lib/api/bff";
import type { PostStatus } from "./status-tabs";

const action =
  "inline-flex min-h-11 items-center gap-1.5 rounded-sm px-3 text-sm font-medium hover:bg-action-soft hover:text-action-hover disabled:opacity-50";

/** Buttons of one row in "Quản lý tin" (UC-POST-04). The API checks ownership and status. */
export function PostActions({ id, status, title }: { id: string; status: PostStatus; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(call: () => Promise<{ error?: unknown; response: Response }>) {
    setBusy(true);
    setError(null);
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

  const path = { params: { path: { id } } };
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1">
        <Link href={`/quan-ly-tin/${id}`} className={action}>
          <PencilLine size={18} aria-hidden="true" /> Sửa
        </Link>
        {status === "DRAFT" ? (
          <button type="button" className={action} disabled={busy} onClick={() => run(() => bff.POST("/api/v1/me/posts/{id}/publish", path))}>
            <Send size={18} aria-hidden="true" /> Đăng tin
          </button>
        ) : null}
        {status === "PUBLISHED" ? (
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
    </div>
  );
}
