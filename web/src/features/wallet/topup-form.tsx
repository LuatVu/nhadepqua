"use client";

import { useState } from "react";
import { Field, Notice, buttonPrimary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import { formatVnd } from "@/lib/format/money";

const PRESETS = [50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000];
export const TOPUP_MIN = 10_000;
export const TOPUP_MAX = 50_000_000;

/** "1.000.000" or "1000000" → 1000000; anything else → NaN. */
export function parseAmount(text: string): number {
  const digits = text.replace(/[.\s,đ]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : Number.NaN;
}

export function amountError(amount: number): string | null {
  if (!Number.isSafeInteger(amount)) return "Nhập số tiền bằng số.";
  if (amount < TOPUP_MIN) return `Tối thiểu ${formatVnd(TOPUP_MIN)}.`;
  if (amount > TOPUP_MAX) return `Tối đa ${formatVnd(TOPUP_MAX)} mỗi lần.`;
  if (amount % 1000 !== 0) return "Số tiền phải là bội số của 1.000đ.";
  return null;
}

/**
 * Top-up through PayOS (UC-WALLET-02, web only): the API opens a payment order and this
 * page moves to PayOS's checkout with the VietQR code. PayOS sends the buyer back to
 * /vi-tien/nap-tien, which waits for the confirmation.
 */
export function TopupForm() {
  const [text, setText] = useState("200.000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = parseAmount(text);
  const invalid = text.trim() ? amountError(amount) : "Nhập số tiền muốn nạp.";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      const result = await bff.POST("/api/v1/me/wallet/topups", { body: { amount } });
      if (!result.data?.data.checkoutUrl) {
        setError(errorMessage(result.error));
        setBusy(false);
        return;
      }
      window.location.assign(result.data.data.checkoutUrl);
    } catch {
      setError("Không kết nối được, vui lòng thử lại.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn nhanh số tiền">
        {PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setText(new Intl.NumberFormat("vi-VN").format(value))}
            aria-pressed={amount === value}
            className={`min-h-11 rounded-full border px-4 text-sm tabular-nums ${
              amount === value ? "border-action bg-action-soft font-medium text-action-hover" : "border-border hover:border-action"
            }`}
          >
            {formatVnd(value)}
          </button>
        ))}
      </div>
      <Field label="Số tiền nạp (đ)" htmlFor="topup-amount" error={error ?? undefined} hint="Từ 10.000đ đến 50.000.000đ, bội số của 1.000đ.">
        <input
          id="topup-amount"
          inputMode="numeric"
          autoComplete="off"
          className={`${inputClass} tabular-nums`}
          value={text}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "topup-amount-error" : undefined}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
        />
      </Field>
      <Notice>
        Thanh toán bằng chuyển khoản ngân hàng (VietQR) qua PayOS; tiền vào ví ngay khi ngân hàng xác nhận. Tiền đã nạp dùng
        chung trên web và ứng dụng, <strong>không hoàn lại</strong> thành tiền mặt.
      </Notice>
      <button type="submit" className={`${buttonPrimary} self-start`} disabled={busy}>
        {busy ? "Đang tạo lệnh nạp…" : Number.isSafeInteger(amount) && !invalid ? `Nạp ${formatVnd(amount)}` : "Nạp tiền"}
      </button>
    </form>
  );
}
