"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Notice } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatDate } from "@/lib/format/price";

type ProjectPost = Schemas["MyProjectPostDto"];

/** Posts other people attached to my project (UC-POST-10): hide one from the project page. */
export function ProjectPostsPanel({ pageId, posts, total }: { pageId: string; posts: ProjectPost[]; total: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function toggle(post: ProjectPost) {
    setBusy(post.publicId);
    setError(null);
    const result = await bff
      .PUT("/api/v1/me/landing-pages/{id}/posts/{postPublicId}", {
        params: { path: { id: pageId, postPublicId: post.publicId } },
        body: { hidden: !post.hidden },
      })
      .catch(() => null);
    setBusy(null);
    if (!result?.response.ok) {
      setError(errorMessage(result?.error));
      return;
    }
    router.refresh();
  }

  return (
    <section className="mt-6 rounded-md border border-border bg-surface p-5">
      <h2 className="text-h4 font-bold">Tin gắn vào dự án ({total.toLocaleString("vi-VN")})</h2>
      <p className="mt-1 text-sm text-text-secondary">Người đăng tin tự chọn dự án. Bạn có thể ẩn tin không phù hợp khỏi trang dự án.</p>
      {error ? (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      ) : null}
      {posts.length === 0 ? (
        <p className="mt-3 text-text-secondary">Chưa có tin nào.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border">
          {posts.map((post) => (
            <li key={post.publicId} className="flex flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link href={post.path} target="_blank" className={`font-medium hover:text-action-hover ${post.hidden ? "text-text-muted line-through" : ""}`}>
                  {post.title}
                </Link>
                <p className="text-sm text-text-secondary">
                  {post.ownerName} · {formatDate(post.publishedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggle(post)}
                disabled={busy === post.publicId}
                className="min-h-11 px-3 text-sm font-medium text-action-hover hover:underline"
              >
                {post.hidden ? "Hiện lại" : "Ẩn khỏi trang"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
