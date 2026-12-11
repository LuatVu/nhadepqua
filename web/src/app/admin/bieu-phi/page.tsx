import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { FeeChange } from "@/features/admin/fee-change";
import { NOT_ADMIN_ONLY } from "@/features/admin/messages";
import { getAdminFees, type AdminFee } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime, formatVnd } from "@/lib/format/money";

export const metadata: Metadata = { title: "Biểu phí" };

/** Fees of paid actions per VIP level (UC-ADMIN-05). Each change is kept in history. */
export default function FeesPage() {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Biểu phí</h1>
      <p className="mt-1 text-text-secondary">Đổi giá có hiệu lực ngay; giá cũ được lưu lại trong lịch sử và nhật ký quản trị.</p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Fees />
      </Suspense>
    </>
  );
}

function price(fee: AdminFee) {
  if (fee.amount !== null) return formatVnd(fee.amount);
  return (
    <>
      {fee.pricePercent}% {fee.baseAction?.label.toLowerCase()}
      {fee.effectiveAmount !== null ? <span className="block text-caption text-text-muted">= {formatVnd(fee.effectiveAmount)}</span> : null}
    </>
  );
}

async function Fees() {
  const fees = await withRole("/admin/bieu-phi", getAdminFees);
  if (fees === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN_ONLY} /></div>;
  const groups = [...new Map(fees.map((f) => [f.action.code, f.action.label])).entries()];
  return (
    <div className="mt-4 flex flex-col gap-4">
      {groups.map(([code, title]) => (
        <section key={code} className="overflow-x-auto rounded-md border border-border bg-surface">
          <h2 className="border-b border-border px-4 py-3 font-bold">{title}</h2>
          <table className="w-full min-w-[36rem] text-sm">
            <thead className="text-left text-text-secondary">
              <tr>
                <th className="px-4 py-2 font-medium">Cấp tin</th>
                <th className="px-4 py-2 font-medium">Giá</th>
                <th className="px-4 py-2 font-medium">Số ngày</th>
                <th className="px-4 py-2 font-medium">Áp dụng từ</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {fees
                .filter((f) => f.action.code === code)
                .map((fee) => (
                  <tr key={fee.id} className="border-t border-border">
                    <td className="px-4 py-2">{fee.vipLevel?.label ?? "Mọi cấp"}</td>
                    <td className="px-4 py-2 tabular-nums">{price(fee)}</td>
                    <td className="px-4 py-2">{fee.durationDays ?? "—"}</td>
                    <td className="px-4 py-2 text-text-secondary">{formatDateTime(fee.activeFrom)}</td>
                    <td className="px-4 py-2 text-right">
                      <FeeChange fee={fee} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}
