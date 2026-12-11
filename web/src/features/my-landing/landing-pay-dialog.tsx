"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Notice, buttonPrimary, buttonSecondary } from "@/components/form";
import { bff, errorCode, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatDate } from "@/lib/format/price";
import { formatVnd } from "@/lib/format/money";

export type LandingFee = Schemas["LandingFeeDto"];

/**
 * Publish or renew a landing page: shows the fee of its kind (L10) and the wallet balance,
 * then pays from the wallet. One Idempotency-Key per opening for renewals; publishing is
 * charged once per page by the API. Mounted only while open.
 */
export function LandingPayDialog({
  id,
  action,
  fee,
  spendable,
  onClose,
  onDone,
}: {
  id: string;
  action: "publish" | "renew";
  fee: LandingFee | undefined;
  spendable: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; topUp: boolean } | null>(null);
  const amount = action === "publish" ? fee?.publishAmount : fee?.renewAmount;
  const days = action === "publish" ? fee?.publishDays : fee?.renewDays;
  const short = amount != null && amount > spendable;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const path = { id };
      const result =
        action === "publish"
          ? await bff.POST("/api/v1/me/landing-pages/{id}/publish", { params: { path } })
          : await bff.POST("/api/v1/me/landing-pages/{id}/renew", { params: { path, header: { "Idempotency-Key": key } } });
      if (!result.data) {
        setError({ text: errorMessage(result.error), topUp: errorCode(result.error) === "INSUFFICIENT_BALANCE" });
        return;
      }
      const paid = result.data.payment.amount > 0 ? ` Đã trừ ${formatVnd(result.data.payment.amount)} từ ví.` : "";
      const until = result.data.data.expiresAt ? ` Hiển thị đến ${formatDate(result.data.data.expiresAt)}.` : "";
      onDone(`${action === "publish" ? "Đã xuất bản trang." : "Đã gia hạn trang."}${paid}${until}`);
    } catch {
      setError({ text: "Không kết nối được, vui lòng thử lại.", topUp: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={action === "publish" ? `Xuất bản ${fee?.kind.label.toLowerCase() ?? "trang"}` : "Gia hạn trang"} onClose={onClose}>
      <p className="text-sm text-text-secondary">
        {action === "publish"
          ? "Trang hiển thị công khai ngay sau khi xuất bản. Bạn vẫn sửa được nội dung miễn phí."
          : "Cộng thêm số ngày hiển thị vào hạn hiện tại. Trang đã hết hạn sẽ hiển thị lại ngay."}
      </p>
      <dl className="mt-4 flex flex-col gap-2 rounded-sm bg-surface-muted p-3">
        <div className="flex justify-between gap-4">
          <dt>Phí</dt>
          <dd className="font-bold tabular-nums">{amount != null ? formatVnd(amount) : "Chưa áp dụng"}</dd>
        </div>
        {days ? (
          <div className="flex justify-between gap-4">
            <dt>Thời gian hiển thị</dt>
            <dd className="tabular-nums">{days} ngày</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt>Số dư dùng được</dt>
          <dd className="tabular-nums">{formatVnd(spendable)}</dd>
        </div>
      </dl>
      {short ? (
        <div className="mt-3">
          <Notice tone="error">
            Số dư chưa đủ.{" "}
            <Link href="/vi-tien/nap-tien" className="font-medium underline">
              Nạp tiền
            </Link>
          </Notice>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Notice tone="error">
            {error.text}{" "}
            {error.topUp ? (
              <Link href="/vi-tien/nap-tien" className="font-medium underline">
                Nạp tiền
              </Link>
            ) : null}
          </Notice>
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className={buttonSecondary}>
          Huỷ
        </button>
        <button type="button" onClick={() => void confirm()} disabled={busy || short || amount == null} className={buttonPrimary}>
          {busy ? "Đang xử lý..." : action === "publish" ? "Xuất bản" : "Gia hạn"}
        </button>
      </div>
    </Dialog>
  );
}
