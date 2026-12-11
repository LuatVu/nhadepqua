import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { Bars, MetricCard } from "@/features/admin/metric";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminDashboard } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime, formatVnd } from "@/lib/format/money";

export const metadata: Metadata = { title: "Dashboard" };

const DAY = 86_400_000;
const vnDate = (time: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(time));
const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Today in Vietnam and the quick ranges ending today. */
function rangePresets() {
  const now = Date.now();
  const today = vnDate(now);
  return {
    today,
    presets: [
      { label: "7 ngày", from: vnDate(now - 6 * DAY), to: today },
      { label: "30 ngày", from: vnDate(now - 29 * DAY), to: today },
      { label: "Tháng này", from: `${today.slice(0, 8)}01`, to: today },
    ],
  };
}

/** Overview of a date range against the one before (UC-ADMIN-02); money for ADMIN only. */
export default function DashboardPage({ searchParams }: PageProps<"/admin">) {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Dashboard</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Board({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
  const query = await searchParams;
  await connection(); // "today" belongs to the request, never to a prerender
  const { today, presets } = rangePresets();
  const from = isDate(query.tu) ? query.tu : presets[0]!.from;
  const to = isDate(query.den) ? query.den : today;
  const board = await withRole("/admin", (token) => getAdminDashboard(token, from, to));
  if (board === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const maxDay = Math.max(1, ...board.days.map((d) => d.newPosts));

  return (
    <div className="mt-4 flex flex-col gap-6">
      <form className="flex flex-wrap items-end gap-2 rounded-md border border-border bg-surface p-4">
        {presets.map((p) => (
          <Link
            key={p.label}
            href={`/admin?tu=${p.from}&den=${p.to}`}
            aria-current={p.from === from && p.to === to ? "page" : undefined}
            className="inline-flex min-h-10 items-center rounded-full border border-border px-4 text-sm hover:border-action aria-[current=page]:border-action aria-[current=page]:bg-action-soft aria-[current=page]:text-action-hover"
          >
            {p.label}
          </Link>
        ))}
        <label className="ml-auto flex flex-col gap-1 text-sm text-text-secondary">
          Từ ngày
          <input type="date" name="tu" defaultValue={from} className="min-h-10 rounded-sm border border-border-input px-2" />
        </label>
        <label className="flex flex-col gap-1 text-sm text-text-secondary">
          Đến ngày
          <input type="date" name="den" defaultValue={to} className="min-h-10 rounded-sm border border-border-input px-2" />
        </label>
        <button className="min-h-10 rounded-sm bg-action px-4 font-medium text-surface hover:bg-action-hover">Xem</button>
      </form>
      <p className="-mt-3 text-sm text-text-secondary">
        So với kỳ trước: {shortDate(board.previousFrom)}–{shortDate(board.previousTo)}. Ngày tính theo giờ Việt Nam.
      </p>

      {board.attention.pendingDesigns + board.attention.openReports + board.attention.frozenWallets + board.attention.failedJobs.length > 0 ? (
        <section aria-label="Cần xử lý" className="flex flex-col gap-2 rounded-md border border-danger bg-danger-soft p-4 text-sm">
          <h2 className="font-bold">Cần xử lý</h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-1">
            {board.attention.pendingDesigns > 0 ? <li><Link href="/admin/duyet-mau" className="underline">{board.attention.pendingDesigns} mẫu nhà chờ duyệt</Link></li> : null}
            {board.attention.openReports > 0 ? <li><Link href="/admin/bao-cao" className="underline">{board.attention.openReports} báo cáo vi phạm</Link></li> : null}
            {board.attention.frozenWallets > 0 ? <li><Link href="/admin/nguoi-dung?vi=dong-bang" className="underline">{board.attention.frozenWallets} ví bị đóng băng</Link></li> : null}
            {board.attention.failedJobs.map((job) => (
              <li key={job.jobName}>
                Job {job.jobName} lỗi{job.finishedAt ? ` lúc ${formatDateTime(job.finishedAt)}` : ""}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="dash-users">
        <h2 id="dash-users" className="mb-2 text-h4 font-bold">Người dùng</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Đăng ký mới" {...board.users.newUsers} />
          <MetricCard label="Đăng nhập trong kỳ" {...board.users.activeUsers} />
          <MetricCard label="Tổng tài khoản (cuối kỳ)" {...board.users.totalUsers} />
        </div>
      </section>

      <section aria-labelledby="dash-posts">
        <h2 id="dash-posts" className="mb-2 text-h4 font-bold">Tin đăng</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Tin mới đăng" {...board.posts.newPosts} />
          <MetricCard label="Tin đang hiển thị" {...board.posts.visiblePosts} />
          <MetricCard label="Tin hết hạn trong kỳ" {...board.posts.expiredPosts} />
        </div>
        <div className="mt-3 rounded-md border border-border bg-surface p-4">
          <h3 className="mb-2 font-medium">Tin mới theo cấp VIP</h3>
          <Bars rows={board.posts.newPostsByVip.map((r) => ({ label: r.label, value: r.value }))} />
        </div>
      </section>

      {board.money ? (
        <section aria-labelledby="dash-money">
          <h2 id="dash-money" className="mb-2 text-h4 font-bold">Tiền</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <MetricCard label="Tiền nạp vào ví" money {...board.money.topups} />
            <MetricCard label="Tiền đã dùng (ví chính)" money {...board.money.usage} />
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="rounded-md border border-border bg-surface p-4">
              <h3 className="mb-2 font-medium">Nạp theo kênh</h3>
              <Bars money rows={board.money.topupsByChannel.map((r) => ({ label: r.label, value: r.value }))} />
            </div>
            <div className="rounded-md border border-border bg-surface p-4">
              <h3 className="mb-2 font-medium">Dùng theo thao tác</h3>
              <Bars money rows={board.money.usageByReason.map((r) => ({ label: r.label, value: r.value }))} />
            </div>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="dash-designs">
        <h2 id="dash-designs" className="mb-2 text-h4 font-bold">Mẫu nhà, nội thất</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard label="Lượt tải bản vẽ" {...board.designs.downloads} />
          <MetricCard label="Lượt bấm sản phẩm nội thất" {...board.designs.furnitureClicks} />
        </div>
      </section>

      <section aria-labelledby="dash-days" className="rounded-md border border-border bg-surface p-4">
        <h2 id="dash-days" className="mb-3 text-h4 font-bold">Theo ngày</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead className="text-left text-text-secondary">
              <tr>
                <th className="py-2 font-medium">Ngày</th>
                <th className="py-2 font-medium">Đăng ký</th>
                <th className="py-2 font-medium">Tin mới</th>
                {board.money ? <th className="py-2 font-medium">Nạp tiền</th> : null}
              </tr>
            </thead>
            <tbody>
              {board.days.map((day) => (
                <tr key={day.date} className="border-t border-border">
                  <td className="py-2">{shortDate(day.date)}</td>
                  <td className="py-2 tabular-nums">{day.newUsers}</td>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <span className="h-2 rounded-full bg-action" style={{ width: `${(day.newPosts / maxDay) * 8}rem` }} />
                      <span className="tabular-nums">{day.newPosts}</span>
                    </span>
                  </td>
                  {board.money ? <td className="py-2 tabular-nums">{formatVnd(day.topups ?? 0)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
