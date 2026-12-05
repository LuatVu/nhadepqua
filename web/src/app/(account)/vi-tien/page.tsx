import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { TopupForm } from "@/features/wallet/topup-form";
import { getTopups, getWallet, getWalletEntries, type Topup } from "@/lib/api/me";
import { withSession } from "@/lib/auth/session";
import { formatDateTime, formatVnd, formatVndSigned } from "@/lib/format/money";

export const metadata: Metadata = { title: "Ví tiền" };

const PAGE_SIZE = 20;

/** Orders the buyer can still pay (link not expired). */
function openTopups(topups: Topup[]): Topup[] {
  const now = Date.now();
  return topups.filter((t) => t.status === "PENDING" && t.checkoutUrl && Date.parse(t.expiresAt) > now);
}

export default function WalletPage({ searchParams }: PageProps<"/vi-tien">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Ví tiền</h1>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <WalletContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function WalletContent({ searchParams }: Pick<PageProps<"/vi-tien">, "searchParams">) {
  const query = await searchParams;
  const page = Math.max(1, Number(query.trang) || 1);
  const [wallet, entries, topups] = await withSession("/vi-tien", (token) =>
    Promise.all([getWallet(token), getWalletEntries(token, page, PAGE_SIZE), getTopups(token)]),
  );
  const open = openTopups(topups);
  // spendable = positive main balance + promotional credit still usable
  const usablePromo = wallet.spendable - Math.max(wallet.mainBalance, 0);

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section className="flex flex-col gap-4" aria-labelledby="balance-heading">
        <h2 id="balance-heading" className="sr-only">
          Số dư
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-md border border-border bg-surface p-4">
            <p className="text-sm text-text-secondary">Ví chính</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${wallet.mainBalance < 0 ? "text-danger" : ""}`}>
              {formatVnd(wallet.mainBalance)}
            </p>
          </div>
          <div className="rounded-md border border-border bg-surface p-4">
            <p className="text-sm text-text-secondary">Khuyến mãi</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{formatVnd(usablePromo)}</p>
            {wallet.promoExpiresAt && usablePromo > 0 ? (
              <p className="text-caption text-text-secondary">Hết hạn {formatDateTime(wallet.promoExpiresAt)}</p>
            ) : null}
          </div>
        </div>
        <p className="text-sm text-text-secondary">
          Khi đăng tin, đẩy tin hay mua gói, tiền khuyến mãi được dùng trước, sau đó tới ví chính.{" "}
          <Link href="/goi-dang-tin" className="text-action-hover underline">
            Xem gói đăng tin
          </Link>
        </p>
        {wallet.isFrozen ? (
          <Notice tone="error">Ví đang tạm khoá để kiểm tra giao dịch. Vui lòng liên hệ hỗ trợ.</Notice>
        ) : wallet.mainBalance < 0 ? (
          <Notice tone="error">
            Số dư âm do một giao dịch nạp tiền đã bị hoàn lại. Hãy nạp thêm để tiếp tục đăng tin và mua dịch vụ.
          </Notice>
        ) : null}

        <div className="rounded-md border border-border bg-surface p-4">
          <h2 className="mb-3 text-lg font-bold">Nạp tiền</h2>
          <TopupForm />
        </div>

        {open.length ? (
          <div className="rounded-md border border-border bg-surface p-4">
            <h2 className="mb-2 font-bold">Lệnh nạp chưa thanh toán</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {open.map((t) => (
                <li key={t.orderCode} className="flex flex-wrap items-center justify-between gap-2">
                  <span className="tabular-nums">
                    #{t.orderCode} · {formatVnd(t.amount)} · hết hạn {formatDateTime(t.expiresAt)}
                  </span>
                  <a href={t.checkoutUrl!} className="text-action-hover underline">
                    Thanh toán
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 text-lg font-bold">
          Lịch sử giao dịch
        </h2>
        {entries.meta.total === 0 ? (
          <p className="rounded-md border border-border bg-surface p-6 text-center text-text-secondary">Chưa có giao dịch nào.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-surface">
            {entries.data.map((entry) => (
              <li key={entry.id} className="flex items-start justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="font-medium">{entry.reason.label}</p>
                  <p className="text-sm text-text-secondary">
                    {formatDateTime(entry.createdAt)} · {entry.source.label}
                    {entry.balanceType === "PROMO" ? " · ví khuyến mãi" : ""}
                  </p>
                  {entry.note ? <p className="truncate text-sm text-text-secondary">{entry.note}</p> : null}
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className={`font-bold ${entry.amount > 0 ? "text-action-hover" : ""}`}>{formatVndSigned(entry.amount)}</p>
                  <p className="text-caption text-text-secondary">Còn {formatVnd(entry.balanceAfter)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          page={page}
          totalPages={Math.ceil(entries.meta.total / PAGE_SIZE)}
          hrefFor={(p) => (p > 1 ? `/vi-tien?trang=${p}` : "/vi-tien")}
        />
      </section>
    </div>
  );
}
