"use client";

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonDanger, buttonPrimary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";

/**
 * Approve or reject a design waiting for review (UC-DESIGN-06); on a public design, reject
 * takes it down. The reason is shown to the designer.
 */
export function ReviewActions({ designId, status }: { designId: string; status: string }) {
  const router = useRouter();
  const id = useId();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const takeDown = status === "APPROVED";

  async function run(action: "approve" | "reject") {
    if (action === "reject" && reason.trim().length < 5) {
      setError("Nhập lý do (ít nhất 5 ký tự), nhà thiết kế sẽ thấy lý do này.");
      return;
    }
    setBusy(action);
    setError(null);
    const path = { params: { path: { id: designId } } };
    const result =
      action === "approve"
        ? await bff.POST("/api/v1/admin/designs/{id}/approve", path).catch(() => null)
        : await bff.POST("/api/v1/admin/designs/{id}/reject", { ...path, body: { reason: reason.trim() } }).catch(() => null);
    setBusy(null);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    router.refresh();
  }

  if (status !== "PENDING_REVIEW" && status !== "APPROVED") return null;
  return (
    <div className="flex flex-col gap-3">
      <Field
        label={takeDown ? "Lý do gỡ (bắt buộc, nhà thiết kế sẽ thấy)" : "Lý do từ chối (bắt buộc khi từ chối, nhà thiết kế sẽ thấy)"}
        htmlFor={`${id}-reason`}
      >
        <textarea
          id={`${id}-reason`}
          rows={3}
          maxLength={1000}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Ví dụ: ảnh mặt tiền có logo của đơn vị khác"
          className={`${inputClass} py-2`}
        />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => void run("reject")} disabled={busy !== null} className={buttonDanger}>
          <X size={20} aria-hidden="true" />
          {busy === "reject" ? "Đang xử lý…" : takeDown ? "Gỡ mẫu" : "Từ chối"}
        </button>
        {takeDown ? null : (
          <button type="button" onClick={() => void run("approve")} disabled={busy !== null} className={buttonPrimary}>
            <Check size={20} aria-hidden="true" />
            {busy === "approve" ? "Đang duyệt…" : "Duyệt và hiển thị"}
          </button>
        )}
      </div>
    </div>
  );
}
