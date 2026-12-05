import { getMe, getQuota, type MyPostDetail } from "@/lib/api/me";
import { getPostOptions, getPropertyTypes, getProvinces, getWards } from "@/lib/api/public";
import { PostForm } from "./post-form";

/** Loads what the post form needs (catalog, quota, the user's contact) and renders it. */
export async function PostFormPage({
  token,
  post,
  initialMessage,
}: {
  token: string;
  post: MyPostDetail | null;
  initialMessage?: { tone: "error" | "info"; text: string };
}) {
  const [provinces, propertyTypes, options, quota, me, wards] = await Promise.all([
    getProvinces(),
    getPropertyTypes(),
    getPostOptions(),
    getQuota(token),
    getMe(token),
    post ? getWards(post.provinceCode) : Promise.resolve([]),
  ]);
  const freeRemaining = quota
    .filter((q) => q.vipLevel.code === "NORMAL")
    .reduce((sum, q) => sum + q.remaining, 0);
  return (
    <PostForm
      post={post}
      provinces={provinces}
      propertyTypes={propertyTypes}
      options={options}
      contact={{ name: me.displayName, phone: me.phone ?? "" }}
      initialWards={wards ?? []}
      freeRemaining={freeRemaining}
      initialMessage={initialMessage}
    />
  );
}

export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Đang tải">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-48 animate-pulse rounded-md border border-border bg-surface" />
      ))}
    </div>
  );
}
