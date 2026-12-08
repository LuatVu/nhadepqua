"use client";

import { ImagePlus, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage, type ApiErrorBody } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatDate } from "@/lib/format/price";
import { ACCEPTED_TYPES, uploadPublicImage } from "../uploads/upload-file";

type Product = Schemas["AdminProductDto"];
type LinkBody = Schemas["ProductLinkBody"];
type Option = Schemas["OptionDto"];

interface LinkRow extends LinkBody {
  key: string;
}

let nextKey = 0;
const row = (link?: Partial<LinkBody>): LinkRow => ({
  key: `link-${++nextKey}`,
  merchant: link?.merchant ?? "SHOPEE",
  affiliateUrl: link?.affiliateUrl ?? "",
  originalUrl: link?.originalUrl ?? null,
  isPrimary: link?.isPrimary ?? false,
});

/** Create or edit a furniture product and its buy links (UC-AFF-01). */
export function ProductForm({
  product,
  categories,
  merchants,
}: {
  product: Product | null;
  categories: Option[];
  merchants: Option[];
}) {
  const router = useRouter();
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({
    name: product?.name ?? "",
    category: product?.category.code ?? categories[0]?.code ?? "",
    brand: product?.brand ?? "",
    description: product?.description ?? "",
    refPrice: product?.refPrice ? String(product.refPrice) : "",
  });
  const [links, setLinks] = useState<LinkRow[]>(() =>
    product?.links.length
      ? product.links.map((l) => row({ ...l, merchant: l.merchant as LinkBody["merchant"] }))
      : [row({ isPrimary: true })],
  );
  const [image, setImage] = useState<{ uploadId?: string; url: string | null }>({ url: product?.imageUrl ?? null });
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: event.target.value }));
  const setLink = (key: string, change: Partial<LinkBody>) =>
    setLinks((list) =>
      list.map((l) => (l.key === key ? { ...l, ...change } : change.isPrimary ? { ...l, isPrimary: false } : l)),
    );

  async function pickImage(picked: File) {
    setBusy("image");
    try {
      const uploaded = await uploadPublicImage(picked, "PRODUCT_IMAGE");
      setImage({ uploadId: uploaded.uploadId, url: uploaded.url });
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function save(status?: "ACTIVE" | "DISCONTINUED") {
    setBusy("save");
    setMessage(null);
    setErrors({});
    const body: Schemas["ProductBody"] = {
      name: values.name.trim(),
      category: values.category,
      brand: values.brand.trim() || null,
      description: values.description.trim() || null,
      refPrice: values.refPrice.trim() ? Number(values.refPrice.replace(/\D/g, "")) : null,
      ...(image.uploadId ? { imageUploadId: image.uploadId } : {}),
      ...(status ? { status } : {}),
      links: links
        .filter((l) => l.affiliateUrl.trim())
        .map(({ merchant, affiliateUrl, originalUrl, isPrimary }) => ({
          merchant,
          affiliateUrl: affiliateUrl.trim(),
          originalUrl: originalUrl?.trim() || null,
          isPrimary,
        })),
    };
    const result = product
      ? await bff.PUT("/api/v1/admin/furniture-products/{id}", { params: { path: { id: product.id } }, body }).catch(() => null)
      : await bff.POST("/api/v1/admin/furniture-products", { body }).catch(() => null);
    setBusy(null);
    if (!result?.data) {
      const fields = (result?.error as ApiErrorBody | undefined)?.error?.details?.fields ?? [];
      setErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
      setMessage({ tone: "error", text: errorMessage(result?.error) });
      return;
    }
    const saved = result.data.data;
    setMessage({ tone: "success", text: "Đã lưu sản phẩm." });
    router.replace(`/admin/san-pham?id=${saved.id}`);
    router.refresh();
  }

  const field = (name: string) => `${id}-${name}`;
  return (
    <section aria-labelledby={field("title")} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
      <h2 id={field("title")} className="text-h4 font-bold">
        {product ? `Sửa: ${product.name}` : "Thêm sản phẩm"}
      </h2>
      <div className="flex items-center gap-3">
        <div className="relative size-20 overflow-hidden rounded-sm bg-surface-muted">
          {image.url ? <Image src={image.url} alt="" fill sizes="80px" className="object-cover" unoptimized /> : null}
        </div>
        <button type="button" onClick={() => file.current?.click()} disabled={busy === "image"} className={buttonSecondary}>
          <ImagePlus size={20} aria-hidden="true" />
          {busy === "image" ? "Đang tải…" : image.url ? "Đổi ảnh" : "Thêm ảnh"}
        </button>
        <input
          ref={file}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          hidden
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked) void pickImage(picked);
            event.target.value = "";
          }}
        />
      </div>
      <Field label="Tên sản phẩm" htmlFor={field("name")} error={errors.name} required>
        <input id={field("name")} value={values.name} onChange={set("name")} maxLength={200} className={inputClass} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Loại" htmlFor={field("category")} error={errors.category} required>
          <select id={field("category")} value={values.category} onChange={set("category")} className={inputClass}>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Thương hiệu" htmlFor={field("brand")} error={errors.brand}>
          <input id={field("brand")} value={values.brand} onChange={set("brand")} maxLength={100} className={inputClass} />
        </Field>
        <Field label="Giá tham khảo (đồng)" htmlFor={field("refPrice")} error={errors.refPrice}>
          <input id={field("refPrice")} inputMode="numeric" value={values.refPrice} onChange={set("refPrice")} className={inputClass} />
        </Field>
      </div>
      <Field label="Mô tả" htmlFor={field("description")} error={errors.description}>
        <textarea id={field("description")} rows={3} maxLength={2000} value={values.description} onChange={set("description")} className={`${inputClass} py-2`} />
      </Field>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-text-secondary">Link mua (link affiliate của nền tảng)</legend>
        {links.map((link, index) => (
          <div key={link.key} className="grid gap-2 rounded-sm border border-border p-2 sm:grid-cols-[150px_minmax(0,1fr)_auto_auto] sm:items-center">
            <select
              aria-label={`Sàn của link ${index + 1}`}
              value={link.merchant}
              onChange={(event) => setLink(link.key, { merchant: event.target.value as LinkBody["merchant"] })}
              className={inputClass}
            >
              {merchants.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.label}
                </option>
              ))}
            </select>
            <input
              aria-label={`Link affiliate ${index + 1}`}
              type="url"
              placeholder="https://"
              value={link.affiliateUrl}
              onChange={(event) => setLink(link.key, { affiliateUrl: event.target.value })}
              className={inputClass}
            />
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="radio"
                name={field("primary")}
                checked={link.isPrimary}
                onChange={() => setLink(link.key, { isPrimary: true })}
                className="size-4 accent-action"
              />
              Link chính
            </label>
            <button
              type="button"
              aria-label={`Xoá link ${index + 1}`}
              onClick={() => setLinks((list) => list.filter((l) => l.key !== link.key))}
              className="inline-flex size-11 items-center justify-center rounded-sm text-danger hover:bg-danger-soft"
            >
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
        {product?.links.some((l) => l.status !== "OK") ? (
          <p className="text-sm text-danger">
            Có link lỗi hoặc hết hàng: {product.links.filter((l) => l.status !== "OK").map((l) => l.merchantLabel).join(", ")}.
          </p>
        ) : null}
        <button type="button" onClick={() => setLinks((list) => [...list, row({ isPrimary: list.length === 0 })])} className={`${buttonSecondary} self-start`}>
          <Plus size={18} aria-hidden="true" />
          Thêm sàn
        </button>
      </fieldset>

      {product ? (
        <p className="text-sm text-text-muted">
          {product.priceCheckedAt ? `Giá cập nhật ${formatDate(product.priceCheckedAt)}. ` : ""}
          Đang dùng trong {product.hotspotCount} điểm nội thất.
          {product.status === "DISCONTINUED" ? " Sản phẩm đang ngừng bán, không hiện trên trang." : ""}
        </p>
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex flex-wrap justify-end gap-2">
        {product ? (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void save(product.status === "DISCONTINUED" ? "ACTIVE" : "DISCONTINUED")}
            className={buttonSecondary}
          >
            {product.status === "DISCONTINUED" ? "Bán lại" : "Ngừng bán"}
          </button>
        ) : null}
        <button type="button" disabled={busy !== null} onClick={() => void save()} className={buttonPrimary}>
          {busy === "save" ? "Đang lưu…" : "Lưu"}
        </button>
      </div>
    </section>
  );
}
