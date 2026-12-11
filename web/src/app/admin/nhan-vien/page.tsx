import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { NOT_ADMIN_ONLY, ROLE_LABELS } from "@/features/admin/messages";
import { getStaff } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime } from "@/lib/format/money";

export const metadata: Metadata = { title: "Phân quyền" };

const ROLES = ["ADMIN", "MODERATOR", "DESIGNER"] as const;

/** Who holds which role (UC-ADMIN-07). Granting and revoking happen on the user's page. */
export default function StaffPage() {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Phân quyền</h1>
      <p className="mt-1 text-text-secondary">
        Cấp hoặc thu hồi quyền trên trang chi tiết của từng{" "}
        <Link href="/admin/nguoi-dung" className="text-action-hover underline">
          người dùng
        </Link>
        . Kiểm duyệt viên làm được: duyệt mẫu nhà, báo cáo, khoá tài khoản, sản phẩm, danh mục, ảnh nền, SEO; không xem doanh thu, không sửa tiền, phí, gói, quyền.
      </p>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Staff />
      </Suspense>
    </>
  );
}

async function Staff() {
  const staff = await withRole("/admin/nhan-vien", getStaff);
  if (staff === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN_ONLY} /></div>;
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      {ROLES.map((role) => {
        const members = staff.filter((m) => m.role === role);
        return (
          <section key={role} className="rounded-md border border-border bg-surface p-4">
            <h2 className="mb-3 text-h4 font-bold">
              {ROLE_LABELS[role]} ({members.length})
            </h2>
            <ul className="flex flex-col gap-2 text-sm">
              {members.map((m) => (
                <li key={m.userId}>
                  <Link href={`/admin/nguoi-dung/${m.userId}`} className="font-medium text-action-hover hover:underline">
                    {m.displayName}
                  </Link>
                  {m.email ? <span className="text-text-muted"> · {m.email}</span> : null}
                  <span className="block text-caption text-text-muted">
                    Từ {formatDateTime(m.grantedAt)}
                    {m.grantedBy ? ` · cấp bởi ${m.grantedBy}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
