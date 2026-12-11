"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Notice, buttonDanger, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";

/** Handle a report: take the design or landing page down (the note goes to its owner) or dismiss. */
export function ResolveReport({ reportId, takeDownLabel = "Gỡ mẫu" }: { reportId: string; takeDownLabel?: string }) {
  const router = useRouter();
  const id = useId();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"TAKE_DOWN" | "DISMISS" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolve(action: "TAKE_DOWN" | "DISMISS") {
    if (note.trim().length < 5) {
      setError("Nhập ghi chú xử lý (ít nhất 5 ký tự).");
      return;
    }
    setBusy(action);
    setError(null);
    const result = await bff
      .POST("/api/v1/admin/reports/{id}/resolve", { params: { path: { id: reportId } }, body: { action, note: note.trim() } })
      .catch(() => null);
    setBusy(null);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-note`} className="text-sm font-medium text-text-secondary">
        Ghi chú xử lý (khi gỡ, nhà thiết kế thấy ghi chú này)
      </label>
      <textarea id={`${id}-note`} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} py-2`} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy !== null} onClick={() => void resolve("DISMISS")} className={buttonSecondary}>
          {busy === "DISMISS" ? "Đang xử lý…" : "Bỏ qua báo cáo"}
        </button>
        <button type="button" disabled={busy !== null} onClick={() => void resolve("TAKE_DOWN")} className={buttonDanger}>
          {busy === "TAKE_DOWN" ? "Đang gỡ…" : takeDownLabel}
        </button>
      </div>
    </div>
  );
}
