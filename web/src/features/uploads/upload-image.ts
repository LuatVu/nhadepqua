"use client";

import { bff, errorMessage } from "@/lib/api/bff";

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_BYTES = 10 * 1024 * 1024;

export interface UploadedImage {
  uploadId: string;
  url: string;
  width: number | null;
  height: number | null;
}

/**
 * Three steps: ask the API for a presigned URL, PUT the file straight to storage, then
 * let the API check what arrived (size, real type, dimensions). Throws a Vietnamese message.
 */
export async function uploadImage(file: File, purpose: "POST_IMAGE" | "AVATAR"): Promise<UploadedImage> {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    throw new Error(`"${file.name}": chỉ nhận ảnh JPG, PNG hoặc WebP.`);
  }
  if (file.size > MAX_BYTES) throw new Error(`"${file.name}" lớn hơn 10 MB.`);

  const created = await bff.POST("/api/v1/uploads", {
    body: { purpose, mimeType: file.type as (typeof ACCEPTED_TYPES)[number], sizeBytes: file.size },
  });
  if (!created.data) throw new Error(errorMessage(created.error));
  const { id, uploadUrl, headers } = created.data.data;

  const put = await fetch(uploadUrl, { method: "PUT", headers, body: file }).catch(() => null);
  if (!put?.ok) throw new Error(`Không tải được "${file.name}" lên, vui lòng thử lại.`);

  const done = await bff.POST("/api/v1/uploads/{id}/complete", { params: { path: { id } } });
  if (!done.data) throw new Error(`"${file.name}": ${errorMessage(done.error)}`);
  return { uploadId: done.data.data.id, url: done.data.data.url, width: done.data.data.width, height: done.data.data.height };
}
