import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FormSkeleton, PostFormPage } from "@/features/my-posts/post-form-page";
import { getMyPost } from "@/lib/api/me";
import { requireAccessToken } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sửa tin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditPostPage({ params, searchParams }: PageProps<"/quan-ly-tin/[id]">) {
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/quan-ly-tin" className="text-sm text-action-hover hover:underline">
        ← Quản lý tin
      </Link>
      <h1 className="mt-2 text-h1-sm font-bold">Sửa tin</h1>
      <div className="mt-6">
        <Suspense fallback={<FormSkeleton />}>
          <EditForm params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function EditForm({ params, searchParams }: PageProps<"/quan-ly-tin/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const token = await requireAccessToken(`/quan-ly-tin/${id}`);
  const post = await getMyPost(token, id);
  if (!post) notFound();
  const initialMessage = query["het-luot"]
    ? {
        tone: "error" as const,
        text: "Tin đã được lưu nháp: đã hết lượt đăng tin miễn phí tháng này và số dư ví không đủ. Hãy nạp tiền hoặc mua gói, rồi đăng ở Quản lý tin.",
      }
    : query["chua-dang"]
      ? { tone: "error" as const, text: "Tin đã được lưu nháp nhưng chưa đăng được. Vui lòng thử đăng lại." }
      : undefined;
  return <PostFormPage token={token} post={post} initialMessage={initialMessage} />;
}
