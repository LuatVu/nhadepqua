import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/features/admin/admin-nav";

/** Admin area (web only): never indexed; the API checks the ADMIN role on every call. */
export const metadata: Metadata = {
  title: { template: "%s | Quản trị", default: "Quản trị" },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="mx-auto grid w-full max-w-page flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)]">
      {/* The menu reads the URL (dynamic segments such as /admin/nguoi-dung/[id]). */}
      <Suspense fallback={<div className="h-11 lg:h-96" />}>
        <AdminNav />
      </Suspense>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
