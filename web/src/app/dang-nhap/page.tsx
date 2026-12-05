import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPanel } from "@/features/auth/login-panel";
import { getAuthProviders } from "@/lib/api/public";
import { safeNextPath } from "@/lib/safe-next";

export const metadata: Metadata = {
  title: "Đăng nhập",
  robots: { index: false, follow: false },
};

export default function LoginPage({ searchParams }: PageProps<"/dang-nhap">) {
  return (
    <main className="mx-auto flex w-full max-w-page flex-1 justify-center px-4 py-10 sm:px-6 sm:py-16">
      <section className="w-full max-w-md rounded-md border border-border bg-surface p-6 shadow-card sm:p-8">
        <h1 className="text-h2-sm font-bold">Đăng nhập</h1>
        <p className="mt-2 text-text-secondary">Đăng tin, quản lý tin và lưu tin yêu thích.</p>
        <div className="mt-6">
          <Suspense fallback={<div className="h-40" aria-busy="true" />}>
            <Panel searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}

async function Panel({ searchParams }: Pick<PageProps<"/dang-nhap">, "searchParams">) {
  const [providers, params] = await Promise.all([getAuthProviders(), searchParams]);
  return <LoginPanel providers={providers} next={safeNextPath(params.next)} />;
}
