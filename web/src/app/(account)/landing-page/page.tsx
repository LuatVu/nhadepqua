import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { buttonPrimary } from "@/components/form";
import { MyLandingList } from "@/features/my-landing/my-landing-list";
import { getLandingFees, getMyLandings, getWallet } from "@/lib/api/me";
import { withSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Landing page của tôi" };

export default function MyLandingPagesPage() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1-sm font-bold">Landing page của tôi</h1>
        <Link href="/landing-page/moi" className={`${buttonPrimary} hidden lg:inline-flex`}>
          Tạo trang mới
        </Link>
      </div>
      <p className="mt-1 text-text-secondary">Trang dự án, trang môi giới và trang doanh nghiệp. Soạn trang trên máy tính.</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Pages />
      </Suspense>
    </>
  );
}

async function Pages() {
  const [pages, fees, wallet] = await withSession("/landing-page", (token) =>
    Promise.all([getMyLandings(token), getLandingFees(token), getWallet(token)]),
  );
  return <MyLandingList pages={pages} fees={fees} spendable={wallet.spendable} />;
}
