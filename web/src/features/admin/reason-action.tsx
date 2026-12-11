"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { Dialog } from "@/components/dialog";
import { Field, Notice, buttonDanger, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { errorMessage } from "@/lib/api/bff";

/** The answer of a typed `bff` call: data on success, the API error otherwise. */
export interface CallResult {
  data?: unknown;
  error?: unknown;
  response: Response;
}

/** Runs a call; returns the API's message on failure, null on success. */
export async function attempt(call: () => Promise<CallResult>): Promise<string | null> {
  const result = await call().catch(() => null);
  if (!result) return "Không kết nối được máy chủ, vui lòng thử lại.";
  return result.response.ok ? null : errorMessage(result.error);
}

/**
 * A button that asks for a reason (stored in the audit log, A3) before an admin change,
 * then refreshes the page.
 */
export function ReasonAction({
  label,
  title,
  description,
  confirmLabel,
  danger = false,
  secondary = false,
  run,
  onOpen,
  children,
}: {
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  secondary?: boolean;
  run: (reason: string) => Promise<CallResult>;
  /** Called each time the dialog opens, e.g. to take a fresh Idempotency-Key. */
  onOpen?: () => void;
  children?: ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (reason.trim().length < 3) {
      setError("Nhập lý do (ít nhất 3 ký tự).");
      return;
    }
    setBusy(true);
    setError(null);
    const failed = await attempt(() => run(reason.trim()));
    setBusy(false);
    if (failed) {
      setError(failed);
      return;
    }
    setOpen(false);
    setReason("");
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          onOpen?.();
          setError(null);
          setOpen(true);
        }} className={danger && !secondary ? buttonDanger : secondary ? buttonSecondary : buttonPrimary}>
        {label}
      </button>
      {open ? (
        <Dialog title={title} onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-3">
            {description ? <div className="text-sm text-text-secondary">{description}</div> : null}
            {children}
            <Field label="Lý do (ghi vào nhật ký quản trị)" htmlFor={`${id}-reason`} required>
              <textarea
                id={`${id}-reason`}
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className={`${inputClass} py-2`}
              />
            </Field>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className={buttonSecondary}>
                Huỷ
              </button>
              <button type="button" disabled={busy} onClick={() => void confirm()} className={danger ? buttonDanger : buttonPrimary}>
                {busy ? "Đang xử lý…" : confirmLabel}
              </button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
