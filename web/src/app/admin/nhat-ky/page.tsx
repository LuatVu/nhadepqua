import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { inputClass } from "@/components/form";
import { Pagination } from "@/components/pagination";
import { AUDIT_ACTION_LABELS, NOT_ADMIN_ONLY, label } from "@/features/admin/messages";
import { getAuditActions, getAuditLogs, type AuditLogParams } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime } from "@/lib/format/money";

export const metadata: Metadata = { title: "Nhật ký quản trị" };

const PAGE_SIZE = 50;
const one = (value: string | string[] | undefined) => (typeof value === "string" && value ? value : undefined);
const isDate = (value: string | undefined) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined);

/** Every admin change with its reason, newest first (UC-ADMIN-07, A3). */
export default function AuditPage({ searchParams }: PageProps<"/admin/nhat-ky">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Nhật ký quản trị</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function json(value: unknown): string | null {
  if (!value || (typeof value === "object" && Object.keys(value).length === 0)) return null;
  return JSON.stringify(value);
}

async function Log({ searchParams }: Pick<PageProps<"/admin/nhat-ky">, "searchParams">) {
  const query = await searchParams;
  const params: AuditLogParams = {
    action: one(query["thao-tac"]),
    from: isDate(one(query.tu)),
    to: isDate(one(query.den)),
    targetId: one(query["doi-tuong"]),
    page: Math.max(1, Number(one(query.trang)) || 1),
    pageSize: PAGE_SIZE,
  };
  const result = await withRole("/admin/nhat-ky", (token) => Promise.all([getAuditLogs(token, params), getAuditActions(token)]));
  if (result === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN_ONLY} /></div>;
  const [list, actions] = result;
  const href = (p: number) => {
    const search = new URLSearchParams();
    for (const key of ["thao-tac", "tu", "den", "doi-tuong"]) {
      const v = one(query[key]);
      if (v) search.set(key, v);
    }
    if (p > 1) search.set("trang", String(p));
    const text = search.toString();
    return text ? `/admin/nhat-ky?${text}` : "/admin/nhat-ky";
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      <form className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Thao tác
          <select name="thao-tac" defaultValue={params.action ?? ""} className={inputClass}>
            <option value="">Tất cả</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {label(AUDIT_ACTION_LABELS, a)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Từ ngày
          <input type="date" name="tu" defaultValue={params.from} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-text-secondary">
          Đến ngày
          <input type="date" name="den" defaultValue={params.to} className={inputClass} />
        </label>
        <button className="min-h-11 rounded-sm bg-action px-5 font-medium text-surface hover:bg-action-hover">Lọc</button>
      </form>

      <ul className="flex flex-col gap-2">
        {list.data.map((row) => {
          const before = json(row.before);
          const after = json(row.after);
          return (
            <li key={row.id} className="rounded-md border border-border bg-surface p-3 text-sm">
              <p>
                <span className="font-medium">{label(AUDIT_ACTION_LABELS, row.action)}</span> ·{" "}
                <Link href={`/admin/nguoi-dung/${row.actor.id}`} className="text-action-hover hover:underline">
                  {row.actor.displayName}
                </Link>{" "}
                · <span className="text-text-muted">{formatDateTime(row.createdAt)}</span>
              </p>
              <p className="text-text-secondary">
                {row.targetType === "USER" ? (
                  <Link href={`/admin/nguoi-dung/${row.targetId}`} className="underline">
                    Người dùng {row.targetId.slice(0, 8)}
                  </Link>
                ) : (
                  `${row.targetType} ${row.targetId}`
                )}
                {row.reason ? ` · Lý do: ${row.reason}` : ""}
              </p>
              {before || after ? (
                <details className="mt-1">
                  <summary className="cursor-pointer text-caption text-text-secondary">Dữ liệu trước / sau</summary>
                  <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all rounded-sm bg-surface-muted p-2 text-caption">
                    {before ? `Trước: ${before}\n` : ""}
                    {after ? `Sau: ${after}` : ""}
                  </pre>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>
      {list.data.length === 0 ? <p className="rounded-md border border-border bg-surface p-8 text-center text-text-secondary">Không có thao tác nào.</p> : null}
      <Pagination page={params.page ?? 1} totalPages={Math.ceil(list.meta.total / PAGE_SIZE)} hrefFor={href} />
    </div>
  );
}
