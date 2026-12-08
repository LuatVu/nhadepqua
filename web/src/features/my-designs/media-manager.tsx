"use client";

import { ArrowLeft, ArrowRight, FileText, ImagePlus, MapPinPlus, Star, Trash2, Upload } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Notice } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatBytes } from "../designs/design-format";
import { toDesignBody, initialDesignValues } from "./design-form-values";
import { ACCEPTED_TYPES, PDF_TYPE, uploadFile, type UploadPurpose } from "../uploads/upload-file";

type MyDesign = Schemas["MyDesignDetailDto"];
type Media = Schemas["EditMediaDto"];

const titleOf = (file: File) => file.name.replace(/\.[^.]+$/, "").slice(0, 120);

/** Renders (public, with furniture points) and drawings (private originals) of a design. */
export function MediaManager({ design, onChange }: { design: MyDesign; onChange: (design: MyDesign) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(0);
  const renders = design.media.filter((m) => m.kind === "RENDER");
  const drawings = design.media.filter((m) => m.kind === "DRAWING");

  async function add(files: FileList | null, purpose: UploadPurpose) {
    if (!files?.length) return;
    setError(null);
    setUploading((n) => n + files.length);
    // One at a time, so the order of the files is the order of the media.
    for (const file of Array.from(files)) {
      try {
        const uploaded = await uploadFile(file, purpose);
        const result = await bff.POST("/api/v1/me/designs/{id}/media", {
          params: { path: { id: design.id } },
          body: { uploadId: uploaded.uploadId, title: titleOf(file) },
        });
        if (!result.data) throw new Error(`"${file.name}": ${errorMessage(result.error)}`);
        onChange(result.data.data);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function remove(media: Media) {
    setError(null);
    const result = await bff
      .DELETE("/api/v1/me/designs/{id}/media/{mediaId}", { params: { path: { id: design.id, mediaId: media.id } } })
      .catch(() => null);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    onChange(result.data.data);
  }

  async function move(list: Media[], index: number, step: -1 | 1) {
    const ids = list.map((m) => m.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(index + step, 0, moved);
    const result = await bff
      .POST("/api/v1/me/designs/{id}/media/order", { params: { path: { id: design.id } }, body: { ids } })
      .catch(() => null);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    onChange(result.data.data);
  }

  async function makeCover(media: Media) {
    // The cover is a field of the design: saved with the current saved values.
    const body = toDesignBody(initialDesignValues(design, design.houseType), media.id);
    const result = await bff.PUT("/api/v1/me/designs/{id}", { params: { path: { id: design.id } }, body }).catch(() => null);
    if (!result?.data) {
      setError(errorMessage(result?.error));
      return;
    }
    onChange(result.data.data);
  }

  return (
    <>
      <section aria-labelledby="renders-heading" className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="renders-heading" className="text-h4 font-bold">
            Ảnh render ({renders.length})
          </h2>
          <span className="text-sm text-text-muted">JPG, PNG hoặc WebP, mỗi ảnh tối đa 25 MB. Hệ thống tự tạo bản WebP.</span>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {renders.map((media, index) => {
            const isCover = design.coverMediaId === media.id || (!design.coverMediaId && index === 0);
            return (
              <li key={media.id} className="flex flex-col overflow-hidden rounded-sm border border-border">
                <div className="relative aspect-[4/3] bg-surface-muted">
                  {media.url ? <Image src={media.url} alt={media.title ?? ""} fill sizes="220px" className="object-cover" unoptimized /> : null}
                  {media.processingStatus !== "READY" ? (
                    <span className="absolute inset-x-2 bottom-2 rounded-sm bg-surface px-2 py-1 text-caption">{media.processingLabel}</span>
                  ) : null}
                  {isCover ? (
                    <span className="absolute left-2 top-2 rounded-full bg-action px-2 py-0.5 text-caption font-bold text-surface">Ảnh bìa</span>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1 p-2 text-sm">
                  <span className="truncate" title={media.title ?? undefined}>
                    {media.title ?? `Ảnh ${index + 1}`}
                  </span>
                  <Link href={`/thiet-ke/${design.id}/anh/${media.id}`} className="inline-flex min-h-9 items-center gap-1 font-medium text-action-hover hover:underline">
                    <MapPinPlus size={16} aria-hidden="true" />
                    {media.hotspots.length > 0 ? `${media.hotspots.length} điểm nội thất` : "Gắn nội thất"}
                  </Link>
                  <div className="flex items-center gap-1">
                    <IconButton label="Chuyển lên trước" disabled={index === 0} onClick={() => void move(renders, index, -1)}>
                      <ArrowLeft size={16} />
                    </IconButton>
                    <IconButton label="Chuyển ra sau" disabled={index === renders.length - 1} onClick={() => void move(renders, index, 1)}>
                      <ArrowRight size={16} />
                    </IconButton>
                    {!isCover ? (
                      <IconButton label="Đặt làm ảnh bìa" onClick={() => void makeCover(media)}>
                        <Star size={16} />
                      </IconButton>
                    ) : null}
                    <IconButton label="Xoá ảnh" onClick={() => void remove(media)} className="ml-auto text-danger">
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </div>
              </li>
            );
          })}
          <li>
            <FilePick label="Thêm ảnh" accept={ACCEPTED_TYPES.join(",")} onPick={(files) => void add(files, "DESIGN_RENDER")} icon={<ImagePlus size={24} aria-hidden="true" />} />
          </li>
        </ul>
      </section>

      <section aria-labelledby="drawings-heading" className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="drawings-heading" className="text-h4 font-bold">
            Bản vẽ ({drawings.length})
          </h2>
          <span className="text-sm text-text-muted">
            PDF (tối đa 50 MB) hoặc ảnh. File gốc chỉ người dùng đã đăng nhập tải được; trang công khai chỉ có bản xem trước có watermark.
          </span>
        </div>
        <ul className="flex flex-col divide-y divide-border">
          {drawings.map((media, index) => (
            <li key={media.id} className="flex flex-wrap items-center gap-3 py-2">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-sm bg-surface-muted text-caption font-bold text-text-secondary">
                {media.mimeType === PDF_TYPE ? "PDF" : <FileText size={20} aria-hidden="true" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{media.title ?? `Bản vẽ ${index + 1}`}</span>
                <span className="text-sm text-text-muted">
                  {[media.pageCount ? `${media.pageCount} trang` : null, media.sizeBytes ? formatBytes(media.sizeBytes) : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${
                  media.processingStatus === "READY"
                    ? "bg-action-soft text-action-hover"
                    : media.processingStatus === "FAILED"
                      ? "bg-danger-soft text-danger"
                      : "bg-highlight-soft text-vip-gold-text"
                }`}
              >
                {media.processingLabel}
              </span>
              <div className="flex items-center gap-1">
                <IconButton label="Chuyển lên" disabled={index === 0} onClick={() => void move(drawings, index, -1)}>
                  <ArrowLeft size={16} className="rotate-90" />
                </IconButton>
                <IconButton label="Chuyển xuống" disabled={index === drawings.length - 1} onClick={() => void move(drawings, index, 1)}>
                  <ArrowRight size={16} className="rotate-90" />
                </IconButton>
                <IconButton label="Xoá bản vẽ" onClick={() => void remove(media)} className="text-danger">
                  <Trash2 size={16} />
                </IconButton>
              </div>
            </li>
          ))}
        </ul>
        <div className="max-w-60">
          <FilePick
            label="Thêm bản vẽ"
            accept={[PDF_TYPE, ...ACCEPTED_TYPES].join(",")}
            onPick={(files) => void add(files, "DESIGN_DRAWING")}
            icon={<Upload size={20} aria-hidden="true" />}
            compact
          />
        </div>
      </section>

      {uploading > 0 ? <Notice>Đang tải lên {uploading} tệp…</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
    </>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex size-9 items-center justify-center rounded-sm hover:bg-surface-muted disabled:opacity-30 ${className}`}
    >
      {children}
    </button>
  );
}

function FilePick({
  label,
  accept,
  onPick,
  icon,
  compact,
}: {
  label: string;
  accept: string;
  onPick: (files: FileList | null) => void;
  icon: React.ReactNode;
  compact?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`flex w-full items-center justify-center gap-2 rounded-sm border border-dashed border-action-border font-medium text-action-hover hover:bg-action-soft ${
          compact ? "min-h-11 px-4" : "aspect-[4/3] flex-col"
        }`}
      >
        {icon}
        {label}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={accept}
        hidden
        onChange={(event) => {
          onPick(event.target.files);
          event.target.value = "";
        }}
      />
    </>
  );
}
