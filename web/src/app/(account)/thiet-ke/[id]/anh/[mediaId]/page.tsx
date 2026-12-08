import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/forbidden";
import { HotspotEditor } from "@/features/my-designs/hotspot-editor";
import { NOT_DESIGNER } from "@/features/my-designs/messages";
import { getMyDesign } from "@/lib/api/me";
import { withRole } from "@/lib/auth/role-page";

export const metadata: Metadata = { title: "Gắn nội thất lên ảnh" };

export default function HotspotsPage({ params }: PageProps<"/thiet-ke/[id]/anh/[mediaId]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
      <Hotspots params={params} />
    </Suspense>
  );
}

async function Hotspots({ params }: Pick<PageProps<"/thiet-ke/[id]/anh/[mediaId]">, "params">) {
  const { id, mediaId } = await params;
  const design = await withRole(`/thiet-ke/${id}/anh/${mediaId}`, (token) => getMyDesign(token, id));
  if (design === "forbidden") return <Forbidden text={NOT_DESIGNER} />;
  const media = design?.media.find((m) => m.id === mediaId && m.kind === "RENDER");
  if (!design || !media) notFound();
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/thiet-ke/${id}`} className="text-sm text-action-hover hover:underline">
        Về mẫu: {design.title}
      </Link>
      <h1 className="text-h1-sm font-bold">Gắn nội thất: {media.title ?? "Ảnh render"}</h1>
      {design.editUnpublishes ? (
        <p className="text-sm text-text-secondary">Mẫu đang hiển thị: lưu thay đổi sẽ đưa mẫu về nháp và cần duyệt lại.</p>
      ) : null}
      <HotspotEditor designId={id} media={media} backHref={`/thiet-ke/${id}`} />
    </div>
  );
}
