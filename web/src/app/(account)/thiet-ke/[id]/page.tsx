import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { Notice } from "@/components/form";
import { DesignEditor } from "@/features/my-designs/design-editor";
import { NOT_DESIGNER } from "@/features/my-designs/messages";
import { getMyDesign } from "@/lib/api/me";
import { getDesignOptions } from "@/lib/api/public";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Sửa mẫu nhà" };

export default function EditDesignPage({ params, searchParams }: PageProps<"/thiet-ke/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
      <EditDesign params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditDesign({ params, searchParams }: PageProps<"/thiet-ke/[id]">) {
  const { id } = await params;
  const created = Boolean((await searchParams).moi);
  const [design, options] = await Promise.all([withRole(`/thiet-ke/${id}`, (token) => getMyDesign(token, id)), getDesignOptions()]);
  if (design === "forbidden") return <Forbidden text={NOT_DESIGNER} />;
  if (!design) notFound();
  return (
    <div className="flex flex-col gap-4">
      <Link href="/thiet-ke" className="text-sm text-action-hover hover:underline">
        Về danh sách mẫu
      </Link>
      {created ? <Notice tone="success">Đã tạo bản nháp. Thêm ảnh render và bản vẽ, rồi gửi duyệt.</Notice> : null}
      <DesignEditor key={design.id} design={design} options={options} />
    </div>
  );
}
