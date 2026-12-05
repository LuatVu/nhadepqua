import type { Metadata } from "next";
import { Suspense } from "react";
import { DangerZone } from "@/features/account/danger-zone";
import { IdentitiesPanel } from "@/features/account/identities-panel";
import { ProfileForm } from "@/features/account/profile-form";
import { getIdentities, getMe } from "@/lib/api/me";
import { getAuthProviders } from "@/lib/api/public";
import { withSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tài khoản" };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-h1-sm font-bold">Tài khoản</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const [me, identities, providers] = await withSession("/tai-khoan", (token) =>
    Promise.all([getMe(token), getIdentities(token), getAuthProviders()]),
  );
  const card = "rounded-md border border-border bg-surface p-4 sm:p-6";
  return (
    <div className="mt-6 flex flex-col gap-6">
      <section className={card} aria-labelledby="profile">
        <h2 id="profile" className="mb-4 text-h4 font-bold">Thông tin cá nhân</h2>
        <ProfileForm me={me} />
      </section>
      <section className={card} aria-labelledby="identities">
        <h2 id="identities" className="mb-4 text-h4 font-bold">Phương thức đăng nhập</h2>
        <IdentitiesPanel identities={identities} providers={providers} />
      </section>
      <section className={card} aria-labelledby="security">
        <h2 id="security" className="mb-4 text-h4 font-bold">Bảo mật</h2>
        <DangerZone />
      </section>
    </div>
  );
}
