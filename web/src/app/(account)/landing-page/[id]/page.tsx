import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/form";
import { LandingEditorPage } from "@/features/my-landing/landing-editor-page";
import { ProjectPostsPanel } from "@/features/my-landing/project-posts-panel";
import { getMyLanding, getMyProjectPosts } from "@/lib/api/me";
import { requireAccessToken } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Sửa landing page" };

export default function EditLandingPage({ params, searchParams }: PageProps<"/landing-page/[id]">) {
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/landing-page" className="text-sm text-action-hover hover:underline">
        Về Landing page của tôi
      </Link>
      <Suspense fallback={<div className="mt-6 h-96 animate-pulse rounded-md bg-surface" aria-busy="true" />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, searchParams }: PageProps<"/landing-page/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const token = await requireAccessToken(`/landing-page/${id}`);
  const page = await getMyLanding(token, id);
  if (!page) notFound();
  const posts = page.kind === "PROJECT" && page.status.code !== "DRAFT" ? await getMyProjectPosts(token, id, { page: 1, pageSize: 50 }) : null;
  return (
    <>
      <h1 className="mt-2 text-h1-sm font-bold">{page.title}</h1>
      {query.moi ? (
        <div className="mt-4">
          <Notice tone="success">Đã tạo bản nháp. Hoàn thiện nội dung rồi bấm Lưu và xuất bản.</Notice>
        </div>
      ) : null}
      <LandingEditorPage token={token} page={page} openPublish={Boolean(query["xuat-ban"])} />
      {posts ? <ProjectPostsPanel pageId={page.id} posts={posts.data} total={posts.meta.total} /> : null}
    </>
  );
}
