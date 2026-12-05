"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Notice, buttonPrimary, buttonSecondary } from "@/components/form";
import type { Schemas } from "@/lib/api/client";
import { bff, errorCode, errorMessage } from "@/lib/api/bff";
import { formatVnd } from "@/lib/format/money";

type PackageInfo = Schemas["PackageDto"];
type Price = PackageInfo["prices"][number];

export function termLabel(price: Pick<Price, "months" | "isSubscription">): string {
  return price.isSubscription ? "Tự gia hạn hằng tháng" : `${price.months} tháng`;
}

/**
 * Term choice and purchase of one package from the wallet (UC-PACKAGE-02/03). The price
 * shown comes from the API; the API computes it again when buying.
 */
export function BuyPackage({ pkg, spendable }: { pkg: PackageInfo; spendable: number }) {
  const router = useRouter();
  const [priceId, setPriceId] = useState(pkg.prices[0]?.id);
  const [confirming, setConfirming] = useState<{ price: Price; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; topUp: boolean } | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const selected = pkg.prices.find((p) => p.id === priceId);

  async function buy() {
    if (!confirming) return;
    setBusy(true);
    setError(null);
    try {
      const result = await bff.POST("/api/v1/me/packages/purchases", {
        params: { header: { "Idempotency-Key": confirming.key } },
        body: { priceId: confirming.price.id },
      });
      if (!result.data) {
        setError({ text: errorMessage(result.error), topUp: errorCode(result.error) === "INSUFFICIENT_BALANCE" });
        return;
      }
      setConfirming(null);
      setDone(`Đã mua ${pkg.name} (${termLabel(confirming.price).toLowerCase()}). Lượt của tháng này dùng được ngay.`);
      router.refresh();
    } catch {
      setError({ text: "Không kết nối được, vui lòng thử lại.", topUp: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <fieldset>
        <legend className="text-sm font-medium text-text-secondary">Kỳ hạn</legend>
        <div className="mt-2 flex flex-col gap-2">
          {pkg.prices.map((price) => (
            <label
              key={price.id}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border px-3 py-2 ${
                price.id === priceId ? "border-action bg-action-soft" : "border-border"
              }`}
            >
              <input
                type="radio"
                name={`price-${pkg.code}`}
                value={price.id}
                checked={price.id === priceId}
                onChange={() => setPriceId(price.id)}
                className="size-4 accent-action"
              />
              <span className="flex-1">
                {termLabel(price)}
                {price.pricePercent < 100 ? (
                  <span className="ml-2 rounded-full bg-action-soft px-2 py-0.5 text-caption font-bold text-action-hover">
                    -{Math.round((100 - price.pricePercent) * 10) / 10}%
                  </span>
                ) : null}
              </span>
              <span className="font-bold tabular-nums">
                {formatVnd(price.amount)}
                {price.isSubscription ? <span className="font-normal text-text-secondary">/tháng</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <button
        type="button"
        className={buttonPrimary}
        disabled={!selected}
        onClick={() => {
          setError(null);
          setDone(null);
          if (selected) setConfirming({ price: selected, key: crypto.randomUUID() });
        }}
      >
        Mua gói
      </button>
      {done ? (
        <p role="status" className="text-sm text-action-hover">
          {done}
        </p>
      ) : null}

      {confirming ? (
        <Dialog title={`Mua ${pkg.name}`} onClose={() => setConfirming(null)}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-text-secondary">Kỳ hạn</dt>
            <dd>{termLabel(confirming.price)}</dd>
            <dt className="text-text-secondary">Thanh toán</dt>
            <dd className="font-bold tabular-nums">{formatVnd(confirming.price.amount)} từ ví</dd>
            <dt className="text-text-secondary">Số dư ví</dt>
            <dd className="tabular-nums">{formatVnd(spendable)}</dd>
          </dl>
          <p className="mt-3 text-sm text-text-secondary">
            {confirming.price.isSubscription
              ? "Mỗi tháng hệ thống tự trừ ví để gia hạn. Không đủ số dư thì gói dừng. Bạn có thể tắt tự gia hạn bất cứ lúc nào, gói vẫn dùng tới hết tháng."
              : `Lượt đăng tin được cấp theo từng tháng trong ${confirming.price.months} tháng; lượt của tháng nào chỉ dùng trong tháng đó, không cộng dồn.`}
          </p>
          {spendable < confirming.price.amount && !error ? (
            <div className="mt-3">
              <Notice tone="error">
                Số dư không đủ.{" "}
                <Link href="/vi-tien" className="underline">
                  Nạp thêm tiền
                </Link>
              </Notice>
            </div>
          ) : null}
          {error ? (
            <div className="mt-3">
              <Notice tone="error">
                {error.text}{" "}
                {error.topUp ? (
                  <Link href="/vi-tien" className="underline">
                    Nạp tiền
                  </Link>
                ) : null}
              </Notice>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className={buttonSecondary} onClick={() => setConfirming(null)} disabled={busy}>
              Huỷ
            </button>
            <button type="button" className={buttonPrimary} onClick={buy} disabled={busy || spendable < confirming.price.amount}>
              {busy ? "Đang xử lý…" : `Thanh toán ${formatVnd(confirming.price.amount)}`}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
