"use client";

import { CircleCheck, CircleX, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonPrimary, buttonSecondary } from "@/components/form";
import { bff } from "@/lib/api/bff";
import { formatVnd } from "@/lib/format/money";

type Status = "PENDING" | "PAID" | "CANCELLED" | "EXPIRED" | "FAILED" | "NOT_FOUND" | "OFFLINE";

const POLL_MS = 2_000;
const MAX_POLLS = 45;

/**
 * Back from PayOS: asks the API about the order until it is settled (the API also asks
 * PayOS, so a late webhook does not keep the buyer waiting). About 90 s at most.
 */
export function TopupResult({ orderCode, cancelled }: { orderCode: number; cancelled: boolean }) {
  const [status, setStatus] = useState<Status>("PENDING");
  const [amount, setAmount] = useState<number | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [gaveUp, setGaveUp] = useState(false);

  useEffect(() => {
    let stopped = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      polls++;
      try {
        const result = await bff.GET("/api/v1/me/wallet/topups/{orderCode}", { params: { path: { orderCode } } });
        if (stopped) return;
        if (result.response.status === 404) return setStatus("NOT_FOUND");
        if (result.data) {
          const order = result.data.data;
          setAmount(order.amount);
          setCheckoutUrl(order.checkoutUrl);
          setStatus(order.status as Status);
          if (order.status !== "PENDING") return;
        }
      } catch {
        if (stopped) return;
      }
      // Cancelled on PayOS: one answer is enough.
      if (cancelled || polls >= MAX_POLLS) return setGaveUp(true);
      timer = setTimeout(poll, POLL_MS);
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [orderCode, cancelled]);

  const box = "flex flex-col items-center gap-3 rounded-md border border-border bg-surface p-8 text-center";
  if (status === "PAID") {
    return (
      <div className={box} role="status">
        <CircleCheck size={48} className="text-action" aria-hidden="true" />
        <p className="text-lg font-bold">Nạp tiền thành công</p>
        {amount !== null ? <p className="tabular-nums">Đã cộng {formatVnd(amount)} vào ví.</p> : null}
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href="/vi-tien" className={buttonPrimary}>
            Xem ví
          </Link>
          <Link href="/quan-ly-tin" className={buttonSecondary}>
            Quản lý tin
          </Link>
        </div>
      </div>
    );
  }
  if (status === "PENDING" && !cancelled) {
    return (
      <div className={box} role="status" aria-live="polite">
        {gaveUp ? null : <LoaderCircle size={48} className="animate-spin text-action" aria-hidden="true" />}
        <p className="text-lg font-bold">{gaveUp ? "Chưa nhận được xác nhận thanh toán" : "Đang chờ ngân hàng xác nhận…"}</p>
        <p className="text-text-secondary">
          {gaveUp
            ? "Nếu bạn đã chuyển khoản, tiền sẽ tự vào ví khi PayOS xác nhận. Bạn có thể đóng trang này."
            : "Thường chỉ mất vài giây sau khi chuyển khoản."}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {checkoutUrl ? (
            <a href={checkoutUrl} className={buttonSecondary}>
              Mở lại trang thanh toán
            </a>
          ) : null}
          <Link href="/vi-tien" className={buttonSecondary}>
            Về ví
          </Link>
        </div>
      </div>
    );
  }
  const text: Record<Exclude<Status, "PAID">, string> = {
    PENDING: "Bạn đã huỷ thanh toán. Ví không bị trừ tiền.",
    CANCELLED: "Lệnh nạp đã huỷ. Ví không thay đổi.",
    EXPIRED: "Lệnh nạp đã hết hạn. Nếu bạn đã chuyển khoản, tiền sẽ tự vào ví khi được xác nhận.",
    FAILED: "Không xử lý được lệnh nạp này. Vui lòng liên hệ hỗ trợ kèm mã lệnh.",
    NOT_FOUND: "Không tìm thấy lệnh nạp.",
    OFFLINE: "Không kết nối được, vui lòng thử lại.",
  };
  return (
    <div className={box} role="status">
      <CircleX size={48} className="text-danger" aria-hidden="true" />
      <p className="text-lg font-bold">{text[status]}</p>
      <p className="text-sm text-text-secondary">Mã lệnh: {orderCode}</p>
      <Link href="/vi-tien" className={`${buttonPrimary} mt-2`}>
        Về ví
      </Link>
    </div>
  );
}
