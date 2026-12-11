import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { inputClass } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { ROLE_LABELS, USER_STATUS_LABELS, PROVIDER_LABELS, label } from "@/features/admin/messages";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminUsers, type AdminUsersParams } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime, formatVnd } from "@/lib/format/money";

export const metadata: Metadata = { title: "Người dùng" };

const PAGE_SIZE = 20;
const STATUSES = ["ACTIVE", "LOCKED", "DELETED"] as const;
const ROLES = ["ADMIN", "MODERATOR", "DESIGNER"] as const;

/** Find users by name, email, phone or id (UC-ADMIN-01). */
export default function UsersPage({ searchParams }: PageProps<"/admin/nguoi-dung">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Người dùng</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Users searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

async function Users({ searchParams }: Pick<PageProps<"/admin/nguoi-dung">, "searchParams">) {
  const query = await searchParams;
  const q = one(query.q)?.trim() || undefined;
  const status = STATUSES.find((s) => s === one(query["trang-thai"]));
  const role = ROLES.find((r) => r === one(query["vai-tro"]));
  const frozen = one(query.vi) === "dong-bang" ? true : undefined;
  const page = Math.max(1, Number(one(query.trang)) || 1);
  const params: AdminUsersParams = { q, status, role, frozen, page, pageSize: PAGE_SIZE };
  const list = await withRole("/admin/nguoi-dung", (token) => getAdminUsers(token, params));
  if (list === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const href = (p: number) => {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (status) search.set("trang-thai", status);
    if (role) search.set("vai-tro", role);
    if (frozen) search.set("vi", "dong-bang");
    if (p > 1) search.set("trang", String(p));
    const text = search.toString();
    return text ? `/admin/nguoi-dung?${text}` : "/admin/nguoi-dung";
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <form className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Tìm theo tên, email, số điện thoại hoặc mã
          <input name="q" defaultValue={q} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Trạng thái
          <select name="trang-thai" defaultValue={status ?? ""} className={inputClass}>
            <option value="">Tất cả</option>
            {STATUSES.map((s) => <option key={s} value={s}>{USER_STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Vai trò
          <select name="vai-tro" defaultValue={role ?? ""} className={inputClass}>
            <option value="">Tất cả</option>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="vi" value="dong-bang" defaultChecked={frozen} className="size-4" />
          Ví đóng băng
        </label>
        <button className="min-h-11 rounded-sm bg-action px-5 font-medium text-surface hover:bg-action-hover">Tìm</button>
      </form>

      <p className="text-sm text-text-secondary">{list.meta.total} tài khoản</p>
      <div className="overflow-x-auto rounded-md border border-border bg-surface">
        <table className="w-full min-w-[48rem] text-sm">
          <thead className="bg-surface-muted text-left text-text-secondary">
            <tr>
              <th className="px-3 py-2 font-medium">Tài khoản</th>
              <th className="px-3 py-2 font-medium">Đăng nhập bằng</th>
              <th className="px-3 py-2 font-medium">Trạng thái</th>
              <th className="px-3 py-2 font-medium">Số dư</th>
              <th className="px-3 py-2 font-medium">Tin hiển thị</th>
              <th className="px-3 py-2 font-medium">Lần đăng nhập cuối</th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((user) => (
              <tr key={user.id} className="border-t border-border align-top">
                <td className="px-3 py-2">
                  <Link href={`/admin/nguoi-dung/${user.id}`} className="font-medium text-action-hover hover:underline">
                    {user.displayName}
                  </Link>
                  <p className="text-text-muted">{[user.email, user.phone].filter(Boolean).join(" · ") || "Không có email"}</p>
                  {user.roles.length > 0 ? <p className="text-caption text-text-secondary">{user.roles.map((r) => ROLE_LABELS[r]).join(", ")}</p> : null}
                </td>
                <td className="px-3 py-2">{user.providers.map((p) => label(PROVIDER_LABELS, p)).join(", ")}</td>
                <td className="px-3 py-2">
                  <span className={user.status === "ACTIVE" ? "" : "font-medium text-danger"}>{USER_STATUS_LABELS[user.status]}</span>
                  {user.walletFrozen ? <p className="text-caption font-medium text-danger">Ví đóng băng</p> : null}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {formatVnd(user.mainBalance)}
                  {user.promoBalance > 0 ? <p className="text-caption text-text-muted">KM {formatVnd(user.promoBalance)}</p> : null}
                </td>
                <td className="px-3 py-2 tabular-nums">{user.visiblePosts}</td>
                <td className="px-3 py-2 text-text-secondary">{user.lastLoginAt ? formatDateTime(user.lastLoginAt) : "Chưa"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.data.length === 0 ? <p className="p-8 text-center text-text-secondary">Không tìm thấy tài khoản nào.</p> : null}
      </div>
      <Pagination page={page} totalPages={Math.ceil(list.meta.total / PAGE_SIZE)} hrefFor={href} />
    </div>
  );
}
