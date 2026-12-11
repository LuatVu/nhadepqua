import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { HeroAdd, HeroList } from "@/features/admin/hero-manager";
import { NOT_ADMIN } from "@/features/my-designs/messages";
import { getAdminHeroSlides } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Ảnh nền trang chủ" };

/** Home page hero photos (UC-ADMIN-09). */
export default function HeroPage() {
  return (
    <>
      <h1 className="text-h1-sm font-bold">Ảnh nền trang chủ</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Slides />
      </Suspense>
    </>
  );
}

async function Slides() {
  const list = await withRole("/admin/anh-nen", getAdminHeroSlides);
  if (list === "forbidden") return <div className="mt-6"><Forbidden text={NOT_ADMIN} /></div>;
  return (
    <div className="mt-4 flex flex-col gap-6">
      <HeroAdd />
      <HeroList slides={list.data} maxShown={list.maxShown} />
    </div>
  );
}
