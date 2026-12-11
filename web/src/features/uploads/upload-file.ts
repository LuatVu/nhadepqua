"use client";

import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";

export type UploadPurpose = Schemas["CreateUploadBody"]["purpose"];
type UploadMime = Schemas["CreateUploadBody"]["mimeType"];

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PDF_TYPE = "application/pdf";
export const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Early checks only, so a too-large file fails before it is sent; the API applies the
 * real limits per purpose (upload-purposes.ts in the backend).
 */
const LIMITS: Partial<Record<UploadPurpose, { maxBytes: number; label: string; pdf: boolean }>> = {
  DESIGN_RENDER: { maxBytes: 25 * 1024 * 1024, label: "25 MB", pdf: false },
  DESIGN_DRAWING: { maxBytes: 50 * 1024 * 1024, label: "50 MB", pdf: true },
  HERO_SLIDE: { maxBytes: 15 * 1024 * 1024, label: "15 MB", pdf: false },
};

export interface UploadedFile {
  uploadId: string;
  /** null for private files (drawings): they are only reachable through signed links */
  url: string | null;
  width: number | null;
  height: number | null;
}

/**
 * Three steps: ask the API for a presigned URL, PUT the file straight to storage, then
 * let the API check what arrived (size, real type, dimensions). Throws a Vietnamese message.
 */
export async function uploadFile(file: File, purpose: UploadPurpose): Promise<UploadedFile> {
  const limit = LIMITS[purpose] ?? { maxBytes: MAX_BYTES, label: "10 MB", pdf: false };
  const isImage = (ACCEPTED_TYPES as readonly string[]).includes(file.type);
  if (!isImage && !(limit.pdf && file.type === PDF_TYPE)) {
    throw new Error(
      limit.pdf ? `"${file.name}": chỉ nhận PDF hoặc ảnh JPG, PNG, WebP.` : `"${file.name}": chỉ nhận ảnh JPG, PNG hoặc WebP.`,
    );
  }
  if (file.size > limit.maxBytes) throw new Error(`"${file.name}" lớn hơn ${limit.label}.`);

  const created = await bff.POST("/api/v1/uploads", {
    body: { purpose, mimeType: file.type as UploadMime, sizeBytes: file.size },
  });
  if (!created.data) throw new Error(errorMessage(created.error));
  const { id, uploadUrl, headers } = created.data.data;

  const put = await fetch(uploadUrl, { method: "PUT", headers, body: file }).catch(() => null);
  if (!put?.ok) throw new Error(`Không tải được "${file.name}" lên, vui lòng thử lại.`);

  const done = await bff.POST("/api/v1/uploads/{id}/complete", { params: { path: { id } } });
  if (!done.data) throw new Error(`"${file.name}": ${errorMessage(done.error)}`);
  const upload = done.data.data;
  return { uploadId: upload.id, url: upload.url, width: upload.width, height: upload.height };
}

export type PublicImage = UploadedFile & { url: string };

/** For purposes stored in the public bucket (post photos, avatars, renders): the URL is always set. */
export async function uploadPublicImage(file: File, purpose: UploadPurpose): Promise<PublicImage> {
  const uploaded = await uploadFile(file, purpose);
  if (!uploaded.url) throw new Error(`"${file.name}": không tải được ảnh, vui lòng thử lại.`);
  return { ...uploaded, url: uploaded.url };
}
