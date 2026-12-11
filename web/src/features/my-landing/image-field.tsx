"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { uploadPublicImage } from "../uploads/upload-file";

export interface EditorImage {
  uploadId: string;
  url: string;
  caption: string;
}

/** One landing page image (LANDING_IMAGE): upload, preview, remove. */
export function ImageField({
  label,
  image,
  onChange,
  aspect = "aspect-[16/9]",
}: {
  label: string;
  image: EditorImage | null;
  onChange: (image: EditorImage | null) => void;
  aspect?: string;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await uploadPublicImage(file, "LANDING_IMAGE");
      onChange({ uploadId: uploaded.uploadId, url: uploaded.url, caption: image?.caption ?? "" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được ảnh.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium text-text-secondary">{label}</span>
      <div className={`relative ${aspect} overflow-hidden rounded-sm border border-dashed border-border-input bg-surface-muted`}>
        {image ? <Image src={image.url} alt="" fill sizes="400px" className="object-cover" /> : null}
        <label
          htmlFor={id}
          className={`absolute inset-0 flex cursor-pointer flex-col items-center justify-center gap-1 text-sm font-medium text-action-hover ${
            image ? "opacity-0 hover:bg-hero-overlay hover:text-surface hover:opacity-100 focus-within:opacity-100" : ""
          }`}
        >
          <ImagePlus size={28} aria-hidden="true" />
          {busy ? "Đang tải lên..." : image ? "Đổi ảnh" : "Chọn ảnh"}
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              void pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {image ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Xoá ${label.toLowerCase()}`}
            className="absolute right-1 top-1 inline-flex size-9 items-center justify-center rounded-full bg-surface text-danger shadow-card"
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
