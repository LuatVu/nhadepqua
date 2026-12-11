import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { AUDIT_ACTION_LABELS, POST_STATUS_LABELS, PROVIDER_LABELS, ROLE_LABELS, USER_STATUS_LABELS, label } from "@/features/admin/messages";
import { GrantRoleAction, LockAction, RevokeRoleAction, UnfreezeAction, WalletAdjustAction } from "@/features/admin/user-actions";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminUser, getMe } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";
import { formatDateTime, formatVnd, formatVndSigned } from "@/lib/format/money";

export const metadata: Metadata = { title: "Chi tiết người dùng" };

/** One account: sign-in methods, wallet, packages, content, admin history (UC-ADMIN-01). */
export default function UserPage({ params }: PageProps<"/admin/nguoi-dung/[id]">) {
  return (
    <>
      <Link href="/admin/nguoi-dung" className="text-sm text-action-hover hover:underline">
        ← Người dùng
      </Link>
      <Suspense fallback={<div className="mt-4 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Detail params={params} />
      </Suspense>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-md border border-border bg-surface p-4">
      <h2 className="mb-3 text-h4 font-bold">{title}</h2>
      {children}
    </section>
  );
}

async function Detail({ params }: Pick<PageProps<"/admin/nguoi-dung/[id]">, "params">) {
  const { id } = await params;
  const result = await withRole(`/admin/nguoi-dung/${id}`, async (token) => {
    const [user, me] = await Promise.all([getAdminUser(token, id), getMe(token)]);
    return { user, me };
  });
  if (result === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  const { user, me } = result;
  if (!user) notFound();
  const isAdmin = me.roles.includes("ADMIN");
  const isStaff = user.roles.some((r) => r === "ADMIN" || r === "MODERATOR");

  return (
    <div className="mt-3 flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-h1-sm font-bold">{user.displayName}</h1>
          <p className="text-text-secondary">
            {USER_STATUS_LABELS[user.status]} · Tạo {formatDateTime(user.createdAt)}
            {user.lastLoginAt ? ` · Đăng nhập ${formatDateTime(user.lastLoginAt)}` : ""}
          </p>
          <p className="text-caption text-text-secondary">Mã: {user.id}</p>
        </div>
        {user.status !== "DELETED" && user.id !== me.id && !isStaff ? <LockAction userId={user.id} locked={user.status === "LOCKED"} /> : null}
      </header>

      {user.sameEmailUsers.length > 0 ? (
        <p className="rounded-sm border border-action-border bg-action-soft p-3 text-sm">
          Cùng email với:{" "}
          {user.sameEmailUsers.map((other, i) => (
            <span key={other.id}>
              {i > 0 ? ", " : ""}
              <Link href={`/admin/nguoi-dung/${other.id}`} className="text-action-hover underline">
                {other.displayName}
              </Link>{" "}
              ({label(USER_STATUS_LABELS, other.status)})
            </span>
          ))}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Liên hệ, đăng nhập">
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-y-1 text-sm">
            <dt className="text-text-secondary">Email</dt>
            <dd>{user.email ?? "Không có"}</dd>
            <dt className="text-text-secondary">Điện thoại</dt>
            <dd>{user.phone ?? "Không có"}</dd>
          </dl>
          <ul className="mt-3 flex flex-col gap-1 text-sm">
            {user.identities.map((identity) => (
              <li key={identity.provider}>
                <span className="font-medium">{label(PROVIDER_LABELS, identity.provider)}</span>
                {identity.email ? ` · ${identity.email}` : ""}
                {identity.lastUsedAt ? <span className="text-text-muted"> · dùng {formatDateTime(identity.lastUsedAt)}</span> : null}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Vai trò">
          {user.roles.length === 0 ? <p className="text-sm text-text-secondary">Người dùng thường.</p> : null}
          <ul className="flex flex-col gap-2">
            {user.roles.map((role) => (
              <li key={role} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{ROLE_LABELS[role]}</span>
                {isAdmin ? <RevokeRoleAction userId={user.id} role={role} /> : null}
              </li>
            ))}
          </ul>
          {isAdmin && user.status === "ACTIVE" ? <div className="mt-3"><GrantRoleAction userId={user.id} roles={user.roles} /></div> : null}
        </Section>

        <Section title="Ví">
          <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-y-1 text-sm">
            <dt className="text-text-secondary">Ví chính</dt>
            <dd className="font-medium tabular-nums">{formatVnd(user.wallet.mainBalance)}</dd>
            <dt className="text-text-secondary">Khuyến mãi</dt>
            <dd className="tabular-nums">
              {formatVnd(user.wallet.promoBalance)}
              {user.wallet.promoExpiresAt ? ` (hết hạn ${formatDateTime(user.wallet.promoExpiresAt)})` : ""}
            </dd>
          </dl>
          {user.wallet.isFrozen ? <p className="mt-2 text-sm font-medium text-danger">Ví đang đóng băng.</p> : null}
          {isAdmin ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {user.status !== "DELETED" ? <WalletAdjustAction userId={user.id} /> : null}
              {user.wallet.isFrozen ? <UnfreezeAction userId={user.id} /> : null}
            </div>
          ) : null}
          {user.recentEntries.length > 0 ? (
            <ul className="mt-3 flex flex-col divide-y divide-border text-sm">
              {user.recentEntries.map((entry) => (
                <li key={entry.id} className="flex justify-between gap-3 py-2">
                  <span>
                    {entry.reason.label}
                    {entry.balanceType === "PROMO" ? " (KM)" : ""}
                    {entry.note ? <span className="block text-caption text-text-muted">{entry.note}</span> : null}
                    <span className="block text-caption text-text-muted">{formatDateTime(entry.createdAt)}</span>
                  </span>
                  <span className={`tabular-nums ${entry.amount < 0 ? "text-danger" : ""}`}>{formatVndSigned(entry.amount)}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </Section>

        <Section title="Gói">
          {user.packages.length === 0 && user.subscriptions.length === 0 ? <p className="text-sm text-text-secondary">Chưa có gói.</p> : null}
          <ul className="flex flex-col gap-2 text-sm">
            {user.packages.map((pkg) => (
              <li key={`${pkg.packageName}-${pkg.startsAt}`}>
                <span className="font-medium">{pkg.packageName}</span> · đến {formatDateTime(pkg.expiresAt)}
                <span className="block text-text-secondary">
                  {pkg.quotas.map((q) => `${q.vipLevel.label}: ${q.remaining}/${q.total}`).join(" · ")}
                </span>
              </li>
            ))}
            {user.subscriptions.map((sub) => (
              <li key={`${sub.packageName}-${sub.currentPeriodEnd}`}>
                Thuê bao {sub.packageName} ({sub.channel}) · {sub.status} · {sub.autoRenew ? "tự gia hạn" : "không tự gia hạn"} đến{" "}
                {formatDateTime(sub.currentPeriodEnd)}
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Nội dung">
          <p className="text-sm">
            Tin: {user.posts.map((p) => `${label(POST_STATUS_LABELS, p.status)} ${p.total}`).join(" · ") || "chưa có"}
          </p>
          <p className="mt-1 text-sm">
            Mẫu nhà: {user.designs.map((p) => `${label(POST_STATUS_LABELS, p.status)} ${p.total}`).join(" · ") || "chưa có"}
          </p>
        </Section>

        <Section title="Lịch sử quản trị">
          {user.recentAudit.length === 0 ? <p className="text-sm text-text-secondary">Chưa có thao tác nào.</p> : null}
          <ul className="flex flex-col gap-2 text-sm">
            {user.recentAudit.map((row) => (
              <li key={row.id}>
                <span className="font-medium">{label(AUDIT_ACTION_LABELS, row.action)}</span> · {row.actor.displayName} ·{" "}
                <span className="text-text-muted">{formatDateTime(row.createdAt)}</span>
                {row.reason ? <span className="block text-text-secondary">{row.reason}</span> : null}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  );
}
