"use client";

import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { uploadPublicImage, type PublicImage } from "@/features/uploads/upload-file";
import { bff } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { attempt, type CallResult } from "./reason-action";

type Slide = Schemas["AdminHeroSlideDto"];
/** Below this width the photo looks soft on large screens; the API refuses under 1280 px. */
const RECOMMENDED_WIDTH = 1920;

function useRun() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(call: () => Promise<CallResult>) {
    setBusy(true);
    setError(null);
    const failed = await attempt(call);
    setBusy(false);
    if (failed) setError(failed);
    else router.refresh();
    return !failed;
  }
  return { busy, error, setError, run };
}

/** Add a slide: upload (HERO_SLIDE), describe, confirm the right to use the photo. */
export function HeroAdd() {
  const id = useId();
  const { busy, error, setError, run } = useRun();
  const [image, setImage] = useState<PublicImage | null>(null);
  const [uploading, setUploading] = useState(false);
  const [alt, setAlt] = useState("");
  const [caption, setCaption] = useState("");
  const [credit, setCredit] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [rights, setRights] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      setImage(await uploadPublicImage(file, "HERO_SLIDE"));
    } catch (e) {
      setError((e as Error).message);
    }
    setUploading(false);
  }

  return (
    <form
      className="grid gap-3 rounded-md border border-border bg-surface p-4 md:grid-cols-[16rem_minmax(0,1fr)]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!image) return;
        void run(() =>
          bff.POST("/api/v1/admin/hero-slides", {
            body: {
              uploadId: image.uploadId,
              alt: alt.trim(),
              caption: caption.trim() || null,
              credit: credit.trim() || null,
              linkUrl: linkUrl.trim() || null,
              isActive: true,
              rightsConfirmed: rights,
            },
          }),
        ).then((ok) => {
          if (ok) {
            setImage(null);
            setAlt("");
            setCaption("");
            setCredit("");
            setLinkUrl("");
            setRights(false);
          }
        });
      }}
    >
      <label className="relative flex aspect-video cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-sm border border-dashed border-border-input bg-surface-muted text-sm text-text-secondary">
        {image ? <Image src={image.url} alt="" fill sizes="256px" className="object-cover" unoptimized /> : null}
        {!image ? (
          <>
            <ImagePlus size={24} aria-hidden="true" />
            {uploading ? "Đang tải lên…" : "Chọn ảnh (ngang, từ 1920 px)"}
          </>
        ) : null}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => void pick(e.target.files?.[0])} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mô tả ảnh (alt)" htmlFor={`${id}-alt`} required className="sm:col-span-2">
          <input id={`${id}-alt`} value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Chú thích" htmlFor={`${id}-caption`}>
          <input id={`${id}-caption`} value={caption} maxLength={200} onChange={(e) => setCaption(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Nguồn ảnh" htmlFor={`${id}-credit`}>
          <input id={`${id}-credit`} value={credit} maxLength={200} onChange={(e) => setCredit(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Liên kết khi bấm (tuỳ chọn)" htmlFor={`${id}-link`} className="sm:col-span-2">
          <input id={`${id}-link`} value={linkUrl} placeholder="/mau-nha-hien-dai" onChange={(e) => setLinkUrl(e.target.value)} className={inputClass} />
        </Field>
        {image?.width && image.width < RECOMMENDED_WIDTH ? (
          <p className="text-sm text-danger sm:col-span-2">Ảnh rộng {image.width} px, nên dùng ảnh từ {RECOMMENDED_WIDTH} px để không bị mờ trên màn hình lớn.</p>
        ) : null}
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} className="mt-0.5 size-4" />
          Tôi xác nhận Nhà Đẹp Quá có quyền sử dụng ảnh này.
        </label>
        {error ? <div className="sm:col-span-2"><Notice tone="error">{error}</Notice></div> : null}
        <div className="sm:col-span-2">
          <button disabled={busy || uploading || !image || !rights || alt.trim().length === 0} className={buttonPrimary}>
            Thêm ảnh nền
          </button>
        </div>
      </div>
    </form>
  );
}

/** The slides in display order; the first `maxShown` active ones appear on the home page. */
export function HeroList({ slides, maxShown }: { slides: Slide[]; maxShown: number }) {
  const { busy, error, run } = useRun();
  const move = (index: number, by: -1 | 1) => {
    const ids = slides.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + by, 0, moved!);
    void run(() => bff.PUT("/api/v1/admin/hero-slides/order", { body: { ids } }));
  };
  const save = (slide: Slide, patch: Partial<Slide>) => {
    const next = { ...slide, ...patch };
    return run(() =>
      bff.PUT("/api/v1/admin/hero-slides/{id}", {
        params: { path: { id: slide.id } },
        body: { alt: next.alt, caption: next.caption, credit: next.credit, linkUrl: next.linkUrl, isActive: next.isActive },
      }),
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-secondary">Trang chủ hiện tối đa {maxShown} ảnh đang bật, theo thứ tự dưới đây.</p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <ul className="flex flex-col gap-3">
        {slides.map((slide, index) => (
          <li key={slide.id} className="grid gap-3 rounded-md border border-border bg-surface p-3 md:grid-cols-[auto_12rem_minmax(0,1fr)_auto] md:items-center">
            <div className="flex gap-1 md:flex-col">
              <button type="button" aria-label="Đưa lên" disabled={busy || index === 0} onClick={() => move(index, -1)} className="rounded-sm p-1 hover:bg-surface-muted disabled:opacity-30">
                <ArrowUp size={16} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Đưa xuống" disabled={busy || index === slides.length - 1} onClick={() => move(index, 1)} className="rounded-sm p-1 hover:bg-surface-muted disabled:opacity-30">
                <ArrowDown size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="relative aspect-video overflow-hidden rounded-sm bg-surface-muted">
              <Image src={slide.imageUrl} alt={slide.alt} fill sizes="192px" className="object-cover" unoptimized />
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <input
                aria-label="Mô tả ảnh"
                defaultValue={slide.alt}
                onBlur={(e) => {
                  const alt = e.target.value.trim();
                  if (alt && alt !== slide.alt) void save(slide, { alt });
                }}
                className={inputClass}
              />
              <p className="text-text-secondary">
                {slide.isShown ? <span className="font-medium text-action-hover">Đang hiện trên trang chủ</span> : slide.isActive ? "Bật, ngoài số ảnh hiển thị" : "Đang tắt"}
                {slide.credit ? ` · Nguồn: ${slide.credit}` : ""}
                {slide.linkUrl ? ` · Liên kết: ${slide.linkUrl}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" disabled={busy} onClick={() => void save(slide, { isActive: !slide.isActive })} className={buttonSecondary}>
                {slide.isActive ? "Tắt" : "Bật"}
              </button>
              <button
                type="button"
                aria-label="Xoá ảnh nền"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Xoá ảnh nền này khỏi danh sách?")) void run(() => bff.DELETE("/api/v1/admin/hero-slides/{id}", { params: { path: { id: slide.id } } }));
                }}
                className="rounded-sm p-2 text-danger hover:bg-danger-soft"
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
