import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LandingEditorPage } from "@/features/my-landing/landing-editor-page";
import { requireAccessToken } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Tạo landing page" };

const KINDS = ["PROJECT", "AGENT_PAGE", "BUSINESS_PAGE"] as const;

export default function NewLandingPage({ searchParams }: PageProps<"/landing-page/moi">) {
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/landing-page" className="text-sm text-action-hover hover:underline">
        Về Landing page của tôi
      </Link>
      <h1 className="mt-2 text-h1-sm font-bold">Tạo landing page</h1>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Editor searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ searchParams }: Pick<PageProps<"/landing-page/moi">, "searchParams">) {
  const raw = (await searchParams)["loai"];
  const kind = KINDS.find((k) => k === raw);
  const token = await requireAccessToken("/landing-page/moi");
  return <LandingEditorPage token={token} page={null} kind={kind} />;
}
