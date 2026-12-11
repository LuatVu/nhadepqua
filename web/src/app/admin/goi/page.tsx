import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { NOT_ADMIN_ONLY } from "@/features/admin/messages";
import { PackageEditor } from "@/features/admin/package-editor";
import { getAdminPackages } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatVnd } from "@/lib/format/money";

export const metadata: Metadata = { title: "Gói dịch vụ" };

/** Packages, their quotas and terms (UC-ADMIN-05). */
export default function PackagesPage() {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Gói dịch vụ</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Packages />
      </Suspense>
    </>
  );
}

async function Packages() {
  const packages = await withRole("/admin/goi", getAdminPackages);
  if (packages === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN_ONLY} /></div>;
  const vipLevels = packages[0]?.quotas.map((q) => q.vipLevel) ?? [];
  return (
    <div className="mt-4 flex flex-col gap-4">
      <div>
        <PackageEditor vipLevels={vipLevels} />
      </div>
      {packages.map((pkg) => (
        <section key={pkg.id} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-h4 font-bold">
                {pkg.name} <span className="text-sm font-normal text-text-muted">({pkg.code})</span>
              </h2>
              <p className="text-sm text-text-secondary">
                {pkg.isFree ? "Gói miễn phí" : `${formatVnd(pkg.monthlyPrice)}/tháng`} · {pkg.isActive ? "Đang bán" : "Ngừng bán"}
                {pkg.activeSubscriptions > 0 ? ` · ${pkg.activeSubscriptions} thuê bao tự gia hạn` : ""}
              </p>
            </div>
            <PackageEditor pkg={pkg} vipLevels={vipLevels} />
          </header>
          <p className="text-sm">
            {pkg.quotas.filter((q) => q.quantity > 0).map((q) => `${q.vipLevel.label}: ${q.quantity} tin`).join(" · ") || "Không có lượt tin"}
          </p>
          <ul className="flex flex-wrap gap-2 text-sm">
            {pkg.prices.map((price) => (
              <li key={price.id} className={`rounded-sm border px-3 py-1 ${price.isActive ? "border-border" : "border-border text-text-muted line-through"}`}>
                {price.months} tháng{price.isSubscription ? " (tự gia hạn)" : ""}: {formatVnd(price.amount)}
                {price.pricePercent !== 100 ? ` (${price.pricePercent}%)` : ""}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
