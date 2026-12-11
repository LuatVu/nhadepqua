"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { LimitedMarkdown } from "@/lib/markdown/limited-markdown";
import { attempt } from "./reason-action";

type SeoPage = Schemas["SeoPageDto"];

/**
 * Custom title, description and intro of a listing page (UC-ADMIN-06, A9). Empty fields
 * fall back to the automatic texts; the intro shows on page 1 only.
 */
export function SeoPageEditor({ initialPath }: { initialPath?: string }) {
  const router = useRouter();
  const id = useId();
  const [path, setPath] = useState(initialPath ?? "");
  const [page, setPage] = useState<SeoPage | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [intro, setIntro] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function load() {
    setBusy(true);
    setError(null);
    setSaved(false);
    const raw = path.trim().replace(/^https?:\/\/[^/]+/, "");
    const result = await bff.GET("/api/v1/admin/seo/page", { params: { query: { path: raw } } }).catch(() => null);
    setBusy(false);
    if (!result?.data) {
      setPage(null);
      setError(errorMessage(result?.error));
      return;
    }
    const loaded = result.data.data;
    setPage(loaded);
    setPath(loaded.path);
    setTitle(loaded.metaTitle ?? "");
    setDescription(loaded.metaDescription ?? "");
    setIntro(loaded.intro ?? "");
  }

  async function save(clear = false) {
    if (!page) return;
    setBusy(true);
    setError(null);
    const body = clear
      ? { path: page.path, metaTitle: null, metaDescription: null, intro: null }
      : { path: page.path, metaTitle: title.trim() || null, metaDescription: description.trim() || null, intro: intro.trim() || null };
    const failed = await attempt(() => bff.PUT("/api/v1/admin/seo/page", { body }));
    setBusy(false);
    if (failed) return setError(failed);
    if (clear) {
      setTitle("");
      setDescription("");
      setIntro("");
    }
    setSaved(true);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 rounded-md border border-border bg-surface p-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <Field label="Đường dẫn trang danh sách" htmlFor={`${id}-path`} className="min-w-64 flex-1" hint="Ví dụ /mua-ban-nha-rieng-ha-noi hoặc /mau-nha-hien-dai">
          <input id={`${id}-path`} value={path} onChange={(e) => setPath(e.target.value)} className={inputClass} />
        </Field>
        <button disabled={busy || !path.trim()} className={buttonSecondary}>
          Mở
        </button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {page ? (
        <>
          <Field label={`Tiêu đề (${title.length}/70)`} htmlFor={`${id}-title`} hint={`Tự động: ${page.autoTitle}`}>
            <input id={`${id}-title`} maxLength={70} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          </Field>
          <Field label={`Mô tả (${description.length}/160)`} htmlFor={`${id}-desc`} hint={`Tự động: ${page.autoDescription}`}>
            <textarea id={`${id}-desc`} rows={2} maxLength={160} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} py-2`} />
          </Field>
          <div className="grid gap-4 lg:grid-cols-2">
            <Field label="Đoạn giới thiệu (hiện cuối trang 1)" htmlFor={`${id}-intro`} hint="Hỗ trợ ## tiêu đề, - danh sách, **đậm**, *nghiêng*, [chữ](/đường-dẫn). Không nhận HTML.">
              <textarea id={`${id}-intro`} rows={10} maxLength={5000} value={intro} onChange={(e) => setIntro(e.target.value)} className={`${inputClass} py-2 font-mono text-sm`} />
            </Field>
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-text-secondary">Xem trước</p>
              <div className="min-h-40 rounded-sm border border-border p-3">
                {intro.trim() ? <LimitedMarkdown source={intro} /> : <p className="text-sm text-text-muted">Chưa có đoạn giới thiệu.</p>}
              </div>
            </div>
          </div>
          {saved ? <Notice tone="success">Đã lưu. Trang công khai cập nhật ngay.</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => void save()} className={buttonPrimary}>
              Lưu
            </button>
            <button type="button" disabled={busy} onClick={() => void save(true)} className={buttonSecondary}>
              Về nội dung tự động
            </button>
            <a href={page.path} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center px-3 text-action-hover underline">
              Xem trang
            </a>
          </div>
        </>
      ) : null}
    </div>
  );
}

/** Add or replace a redirect (A9): 301/308 to a path, or 410 for a page gone for good. */
export function RedirectForm() {
  const router = useRouter();
  const id = useId();
  const [fromPath, setFromPath] = useState("");
  const [toPath, setToPath] = useState("");
  const [statusCode, setStatusCode] = useState<301 | 308 | 410>(301);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        void attempt(() =>
          bff.PUT("/api/v1/admin/seo/redirects", {
            body: { fromPath: fromPath.trim(), toPath: statusCode === 410 ? null : toPath.trim(), statusCode },
          }),
        ).then((failed) => {
          setBusy(false);
          if (failed) return setError(failed);
          setFromPath("");
          setToPath("");
          router.refresh();
        });
      }}
    >
      <Field label="Từ đường dẫn" htmlFor={`${id}-from`} required>
        <input id={`${id}-from`} value={fromPath} placeholder="/duong-dan-cu" onChange={(e) => setFromPath(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Đến" htmlFor={`${id}-to`}>
        <input id={`${id}-to`} value={toPath} disabled={statusCode === 410} placeholder="/duong-dan-moi" onChange={(e) => setToPath(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Kiểu" htmlFor={`${id}-code`}>
        <select id={`${id}-code`} value={statusCode} onChange={(e) => setStatusCode(Number(e.target.value) as 301 | 308 | 410)} className={inputClass}>
          <option value={301}>301 chuyển hẳn</option>
          <option value={308}>308 chuyển hẳn</option>
          <option value={410}>410 đã gỡ</option>
        </select>
      </Field>
      <button disabled={busy || !fromPath.trim()} className={buttonPrimary}>
        Lưu
      </button>
      {error ? <div className="sm:col-span-4"><Notice tone="error">{error}</Notice></div> : null}
    </form>
  );
}

export function DeleteRedirect({ fromPath }: { fromPath: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (!window.confirm(`Xoá chuyển hướng ${fromPath}?`)) return;
        void attempt(() => bff.DELETE("/api/v1/admin/seo/redirects", { params: { query: { fromPath } } })).then((failed) => {
          if (failed) window.alert(failed);
          else router.refresh();
        });
      }}
      className="text-sm text-danger underline"
    >
      Xoá
    </button>
  );
}
