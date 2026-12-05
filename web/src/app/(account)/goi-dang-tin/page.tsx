import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BuyPackage, termLabel } from "@/features/packages/buy-package";
import { SubscriptionToggle } from "@/features/packages/subscription-toggle";
import { getMyPackages, getWallet } from "@/lib/api/me";
import { getPackages } from "@/lib/api/public";
import { withSession } from "@/lib/auth/session";
import { formatDate } from "@/lib/format/price";
import { formatVnd } from "@/lib/format/money";

export const metadata: Metadata = { title: "Gói đăng tin" };

const SUBSCRIPTION_STATUS: Record<string, string> = {
  ACTIVE: "Đang dùng",
  GRACE_PERIOD: "Đang dùng",
  CANCELED: "Đã kết thúc",
  EXPIRED: "Đã dừng (không đủ số dư)",
};

export default function PackagesPage() {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Gói đăng tin</h1>
      <p className="mt-1 text-text-secondary">
        Mỗi gói cấp lượt đăng tin VIP và tin thường cho từng tháng. Lượt trong gói được dùng trước khi trừ tiền ví.
      </p>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Packages />
      </Suspense>
    </>
  );
}

async function Packages() {
  const [packages, [wallet, mine]] = await Promise.all([
    getPackages(),
    withSession("/goi-dang-tin", (token) => Promise.all([getWallet(token), getMyPackages(token)])),
  ]);
  const paid = packages.filter((p) => !p.isFree && p.prices.length);
  const free = packages.find((p) => p.isFree);
  const subscriptions = mine.subscriptions.filter((s) => s.status === "ACTIVE" || s.status === "GRACE_PERIOD");

  return (
    <div className="mt-4 flex flex-col gap-6">
      <p className="text-text-secondary">
        Số dư ví: <strong className="tabular-nums text-text">{formatVnd(wallet.spendable)}</strong>
        {" · "}
        <Link href="/vi-tien" className="text-action-hover underline">
          Nạp tiền
        </Link>
        {" · "}
        <Link href="/quan-ly-tin" className="text-action-hover underline">
          Quản lý tin
        </Link>
      </p>

      {subscriptions.length ? (
        <section aria-labelledby="subs-heading" className="rounded-md border border-border bg-surface p-4">
          <h2 id="subs-heading" className="mb-3 text-lg font-bold">
            Gói tự gia hạn của bạn
          </h2>
          <ul className="flex flex-col gap-3">
            {subscriptions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {s.packageName} · {formatVnd(s.amount)}/tháng
                  </p>
                  <p className="text-sm text-text-secondary">
                    Kỳ hiện tại tới {formatDate(s.currentPeriodEnd)} ·{" "}
                    {s.autoRenew ? "tự gia hạn bằng số dư ví" : "đã tắt tự gia hạn, kết thúc khi hết kỳ"}
                  </p>
                </div>
                <SubscriptionToggle id={s.id} autoRenew={s.autoRenew} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <ul className="grid gap-4 md:grid-cols-3">
        {paid.map((pkg) => (
          <li key={pkg.code} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
            <div>
              <h2 className="text-lg font-bold">{pkg.name}</h2>
              <p className="tabular-nums text-text-secondary">{formatVnd(pkg.monthlyPrice)}/tháng</p>
            </div>
            <div>
              <p className="text-sm font-medium text-text-secondary">Mỗi tháng gồm</p>
              <ul className="mt-1 flex flex-col gap-0.5">
                {pkg.quotas.map((q) => (
                  <li key={q.vipLevel.code}>
                    <strong className="tabular-nums">{q.quantity}</strong> {q.vipLevel.label}
                  </li>
                ))}
              </ul>
            </div>
            <BuyPackage pkg={pkg} spendable={wallet.spendable} />
          </li>
        ))}
      </ul>

      {free ? (
        <p className="text-sm text-text-secondary">
          Ngoài ra mỗi tài khoản có {free.quotas.map((q) => `${q.quantity} ${q.vipLevel.label.toLowerCase()}`).join(", ")}{" "}
          miễn phí mỗi tháng.
        </p>
      ) : null}

      {mine.purchases.length ? (
        <section aria-labelledby="purchases-heading">
          <h2 id="purchases-heading" className="mb-3 text-lg font-bold">
            Gói đã mua
          </h2>
          <ul className="divide-y divide-border rounded-md border border-border bg-surface">
            {mine.purchases.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <p className="font-medium">
                    {p.packageName} · {termLabel({ months: p.months, isSubscription: p.isSubscription })}
                  </p>
                  <p className="text-sm text-text-secondary">
                    {formatDate(p.startsAt)} – {formatDate(p.expiresAt)}
                  </p>
                </div>
                <p className="font-bold tabular-nums">{formatVnd(p.amount)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {mine.subscriptions.some((s) => s.status === "EXPIRED") ? (
        <p className="text-sm text-text-secondary">
          Gói tự gia hạn dừng khi số dư ví không đủ lúc gia hạn ({SUBSCRIPTION_STATUS.EXPIRED.toLowerCase()}). Bạn có thể mua lại bất cứ
          lúc nào.
        </p>
      ) : null}
    </div>
  );
}
