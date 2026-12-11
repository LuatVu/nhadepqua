"use client";

import { Flag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { useSignedInUser } from "../auth/use-signed-in-user";

type Reason = Schemas["CreateReportBody"]["reason"];

/** Content report on a design (UC-DESIGN-13) or a landing page; a moderator handles it. */
export function ReportLink({
  publicId,
  reasons,
  targetType = "DESIGN",
  label = "Báo cáo vi phạm bản quyền hoặc nội dung",
}: {
  publicId: number;
  reasons: Schemas["CodeLabelDto"][];
  targetType?: Schemas["CreateReportBody"]["targetType"];
  label?: string;
}) {
  const user = useSignedInUser();
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason | "">("");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!reason) {
      setMessage({ tone: "error", text: "Chọn lý do báo cáo." });
      return;
    }
    setBusy(true);
    const result = await bff
      .POST("/api/v1/reports", {
        body: { targetType, targetPublicId: publicId, reason, detail: detail.trim() || null },
      })
      .catch(() => null);
    setBusy(false);
    if (!result?.data) {
      setMessage({ tone: "error", text: errorMessage(result?.error) });
      return;
    }
    setMessage({ tone: "success", text: "Đã gửi báo cáo. Quản trị viên sẽ xem xét sớm." });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!user) {
            router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
            return;
          }
          setMessage(null);
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-text-secondary underline hover:text-action-hover"
      >
        <Flag size={16} aria-hidden="true" />
        {label}
      </button>
      {open ? (
        <Dialog title="Báo cáo mẫu nhà" onClose={() => setOpen(false)}>
          {message?.tone === "success" ? (
            <div className="flex flex-col gap-4">
              <Notice tone="success">{message.text}</Notice>
              <button type="button" onClick={() => setOpen(false)} className={buttonSecondary}>
                Đóng
              </button>
            </div>
          ) : (
            <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium text-text-secondary">Lý do</legend>
                {reasons.map((option) => (
                  <label key={option.code} className="flex min-h-10 items-center gap-2">
                    <input
                      type="radio"
                      name={`${id}-reason`}
                      value={option.code}
                      checked={reason === option.code}
                      onChange={() => setReason(option.code as Reason)}
                      className="size-5 accent-action"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              <Field label="Chi tiết (không bắt buộc)" htmlFor={`${id}-detail`} hint="Ví dụ: link mẫu gốc nếu là vi phạm bản quyền.">
                <textarea
                  id={`${id}-detail`}
                  rows={3}
                  maxLength={1000}
                  value={detail}
                  onChange={(event) => setDetail(event.target.value)}
                  className={`${inputClass} py-2`}
                />
              </Field>
              {message ? <Notice tone="error">{message.text}</Notice> : null}
              <button type="submit" disabled={busy} className={buttonPrimary}>
                {busy ? "Đang gửi…" : "Gửi báo cáo"}
              </button>
            </form>
          )}
        </Dialog>
      ) : null}
    </>
  );
}
