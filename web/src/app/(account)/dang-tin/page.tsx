import type { Metadata } from "next";
import { Suspense } from "react";
import { FormSkeleton, PostFormPage } from "@/features/my-posts/post-form-page";
import { requireAccessToken } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Đăng tin" };

export default function NewPostPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-h1-sm font-bold">Đăng tin mới</h1>
      <p className="mt-1 text-text-secondary">Tin hiển thị ngay khi đăng, trong 30 ngày.</p>
      <div className="mt-6">
        <Suspense fallback={<FormSkeleton />}>
          <NewPostForm />
        </Suspense>
      </div>
    </div>
  );
}

async function NewPostForm() {
  const token = await requireAccessToken("/dang-tin");
  return <PostFormPage token={token} post={null} />;
}
