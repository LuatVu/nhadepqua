"use client";

import { ArrowLeft, ArrowRight, ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorCode, errorMessage, type ApiErrorBody } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import type { PostOptions, PropertyType, Province } from "@/lib/api/public";
import { formatPrice } from "@/lib/format/price";
import { ACCEPTED_TYPES, uploadPublicImage, type PublicImage } from "../uploads/upload-file";
import { ProjectPicker, type ProjectChoice } from "./project-picker";

type PostDetail = Schemas["MyPostDetailDto"];
type PostBody = Schemas["PostBody"];
type WardOption = { code: string; fullName: string; name: string };

export const MAX_IMAGES = 20;

interface Values {
  transactionType: "SELL" | "RENT";
  propertyType: string;
  provinceCode: string;
  wardCode: string;
  address: string;
  title: string;
  description: string;
  price: string;
  negotiable: boolean;
  areaM2: string;
  bedrooms: string;
  bathrooms: string;
  floors: string;
  frontageM: string;
  roadWidthM: string;
  direction: string;
  furniture: string;
  legalStatus: string;
  contactName: string;
  contactPhone: string;
  project: ProjectChoice | null;
}

const str = (value: number | string | null | undefined) => (value === null || value === undefined ? "" : String(value));
const num = (value: string) => (value.trim() === "" ? null : Number(value.replace(",", ".")));

function initialValues(post: PostDetail | null, contact: { name: string; phone: string }): Values {
  return {
    transactionType: (post?.transactionType as Values["transactionType"]) ?? "SELL",
    propertyType: post?.propertyType ?? "",
    provinceCode: post?.provinceCode ?? "",
    wardCode: post?.wardCode ?? "",
    address: post?.address ?? "",
    title: post?.title ?? "",
    description: post?.description ?? "",
    price: str(post?.price),
    negotiable: post ? post.price === null : false,
    areaM2: str(post?.areaM2),
    bedrooms: str(post?.bedrooms),
    bathrooms: str(post?.bathrooms),
    floors: str(post?.floors),
    frontageM: str(post?.frontageM),
    roadWidthM: str(post?.roadWidthM),
    direction: post?.direction ?? "",
    furniture: post?.furniture ?? "",
    legalStatus: post?.legalStatus ?? "",
    contactName: post?.contactName ?? contact.name,
    contactPhone: post?.contactPhone ?? contact.phone,
    project: post?.project ? { publicId: post.project.publicId, title: post.project.title } : null,
  };
}

export function toBody(values: Values, images: PublicImage[]): PostBody {
  return {
    transactionType: values.transactionType,
    propertyType: values.propertyType,
    provinceCode: values.provinceCode,
    wardCode: values.wardCode,
    address: values.address.trim() || null,
    title: values.title.trim(),
    description: values.description.trim(),
    price: values.negotiable ? null : num(values.price.replace(/[.\s]/g, "")),
    areaM2: num(values.areaM2) ?? 0,
    bedrooms: num(values.bedrooms),
    bathrooms: num(values.bathrooms),
    floors: num(values.floors),
    frontageM: num(values.frontageM),
    roadWidthM: num(values.roadWidthM),
    direction: (values.direction || null) as PostBody["direction"],
    furniture: (values.furniture || null) as PostBody["furniture"],
    legalStatus: (values.legalStatus || null) as PostBody["legalStatus"],
    contactName: values.contactName.trim(),
    contactPhone: values.contactPhone.trim(),
    imageUploadIds: images.map((image) => image.uploadId),
    projectPublicId: values.project?.publicId ?? null,
  };
}

/**
 * One form for new and existing posts (UC-POST-01/02), all screen sizes. The API
 * decides status and fees; "Đăng tin" spends one free post when there is quota left.
 */
export function PostForm({
  post,
  provinces,
  propertyTypes,
  options,
  contact,
  initialWards,
  freeRemaining,
  initialMessage,
}: {
  post: PostDetail | null;
  provinces: Province[];
  propertyTypes: PropertyType[];
  options: PostOptions;
  contact: { name: string; phone: string };
  initialWards: WardOption[];
  /** Free NORMAL posts left this month */
  freeRemaining: number;
  initialMessage?: { tone: "error" | "info"; text: string };
}) {
  const router = useRouter();
  const id = useId();
  const [values, setValues] = useState<Values>(() => initialValues(post, contact));
  const [images, setImages] = useState<PublicImage[]>(() =>
    (post?.images ?? []).flatMap((image) => (image.uploadId ? [{ ...image, uploadId: image.uploadId }] : [])),
  );
  const [wards, setWards] = useState<WardOption[]>(initialWards);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState<"draft" | "publish" | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "info"; text: string } | null>(initialMessage ?? null);

  const isDraft = !post || post.status.code === "DRAFT";
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((v) => ({ ...v, [key]: value }));
  const fid = (name: string) => `${id}-${name}`;
  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${fid(name)}-error` } : {});

  async function chooseProvince(code: string) {
    setValues((v) => ({ ...v, provinceCode: code, wardCode: "", project: null }));
    setWards([]);
    if (!code) return;
    const response = await fetch(`/api/catalog/provinces/${code}/wards`).catch(() => null);
    if (response?.ok) {
      const list = ((await response.json()) as { data: WardOption[] }).data;
      setWards(list.sort((a, b) => a.name.localeCompare(b.name, "vi")));
    }
  }

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_IMAGES - images.length;
    const chosen = Array.from(files).slice(0, room);
    if (files.length > room) setMessage({ tone: "error", text: `Mỗi tin có tối đa ${MAX_IMAGES} ảnh.` });
    setUploading((n) => n + chosen.length);
    await Promise.all(
      chosen.map(async (file) => {
        try {
          const uploaded = await uploadPublicImage(file, "POST_IMAGE");
          setImages((list) => [...list, uploaded]);
        } catch (error) {
          setMessage({ tone: "error", text: (error as Error).message });
        } finally {
          setUploading((n) => n - 1);
        }
      }),
    );
  }

  const move = (index: number, delta: number) =>
    setImages((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item);
      return next;
    });

  function showErrors(error: unknown) {
    const fields = (error as ApiErrorBody).error?.details?.fields ?? [];
    const byField: Record<string, string> = {};
    for (const field of fields) byField[field.field.split(".")[0]] ??= field.message;
    setErrors(byField);
    setMessage({
      tone: "error",
      text: fields.length ? "Vui lòng kiểm tra lại các ô được đánh dấu." : errorMessage(error),
    });
  }

  async function save(publish: boolean) {
    setSaving(publish ? "publish" : "draft");
    setErrors({});
    setMessage(null);
    try {
      const body = toBody(values, images);
      const saved = post
        ? await bff.PUT("/api/v1/me/posts/{id}", { params: { path: { id: post.id } }, body })
        : await bff.POST("/api/v1/me/posts", { body });
      if (!saved.data) return showErrors(saved.error);
      const postId = saved.data.data.id;

      if (publish) {
        const published = await bff.POST("/api/v1/me/posts/{id}/publish", { params: { path: { id: postId } }, body: {} });
        if (!published.data) {
          const noQuota = errorCode(published.error) === "INSUFFICIENT_BALANCE";
          // A new post was saved as a draft: continue on its edit page.
          if (!post) return router.replace(`/quan-ly-tin/${postId}?${noQuota ? "het-luot=1" : "chua-dang=1"}`);
          setMessage({ tone: "error", text: errorMessage(published.error) });
          return;
        }
        router.push(`/quan-ly-tin?trang-thai=dang-hien-thi&da-dang=1`);
      } else {
        router.push(post && !isDraft ? "/quan-ly-tin" : "/quan-ly-tin?trang-thai=nhap");
      }
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Không kết nối được, vui lòng thử lại." });
    } finally {
      setSaving(null);
    }
  }

  const unit = values.transactionType === "RENT" ? "month" : "total";
  const priceNumber = num(values.price.replace(/[.\s]/g, ""));
  const busy = saving !== null || uploading > 0;

  return (
    <form
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save(isDraft);
      }}
    >
      {message ? (
        <Notice tone={message.tone}>{message.text}</Notice>
      ) : null}

      <section className="rounded-md border border-border bg-surface p-4 sm:p-6">
        <h2 className="text-h4 font-bold">Thông tin cơ bản</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <fieldset className="flex flex-col gap-1 md:col-span-2">
            <legend className="text-sm font-medium text-text-secondary">
              Nhu cầu<span className="text-danger"> *</span>
            </legend>
            <div className="mt-1 flex gap-2">
              {(["SELL", "RENT"] as const).map((tx) => (
                <label
                  key={tx}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border border-border-input px-4 has-[:checked]:border-action has-[:checked]:bg-action-soft has-[:checked]:font-medium"
                >
                  <input
                    type="radio"
                    name="transactionType"
                    value={tx}
                    checked={values.transactionType === tx}
                    onChange={() => set("transactionType", tx)}
                    className="accent-action"
                  />
                  {tx === "SELL" ? "Bán" : "Cho thuê"}
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Loại nhà đất" htmlFor={fid("propertyType")} error={errors.propertyType} required>
            <select id={fid("propertyType")} className={inputClass} value={values.propertyType} onChange={(e) => set("propertyType", e.target.value)} {...invalid("propertyType")}>
              <option value="">Chọn loại nhà đất</option>
              {propertyTypes.map((type) => (
                <option key={type.code} value={type.code}>
                  {type.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="hidden md:block" />
          <Field label="Tỉnh / thành phố" htmlFor={fid("provinceCode")} error={errors.provinceCode} required>
            <select id={fid("provinceCode")} className={inputClass} value={values.provinceCode} onChange={(e) => void chooseProvince(e.target.value)} {...invalid("provinceCode")}>
              <option value="">Chọn tỉnh / thành phố</option>
              {provinces.map((province) => (
                <option key={province.code} value={province.code}>
                  {province.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phường / xã" htmlFor={fid("wardCode")} error={errors.wardCode} required>
            <select
              id={fid("wardCode")}
              className={inputClass}
              value={values.wardCode}
              disabled={!values.provinceCode || wards.length === 0}
              onChange={(e) => set("wardCode", e.target.value)}
              {...invalid("wardCode")}
            >
              <option value="">{values.provinceCode ? "Chọn phường / xã" : "Chọn tỉnh trước"}</option>
              {wards.map((ward) => (
                <option key={ward.code} value={ward.code}>
                  {ward.fullName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Địa chỉ (số nhà, đường)" htmlFor={fid("address")} error={errors.address} className="md:col-span-2">
            <input id={fid("address")} className={inputClass} value={values.address} maxLength={200} onChange={(e) => set("address", e.target.value)} {...invalid("address")} />
          </Field>
          <ProjectPicker
            id={fid("projectPublicId")}
            provinceCode={values.provinceCode}
            value={values.project}
            error={errors.projectPublicId}
            onChange={(project) => set("project", project)}
          />
        </div>
      </section>

      <section className="rounded-md border border-border bg-surface p-4 sm:p-6">
        <h2 className="text-h4 font-bold">Nội dung tin</h2>
        <div className="mt-4 grid gap-4">
          <Field label="Tiêu đề" htmlFor={fid("title")} error={errors.title} hint={`${values.title.trim().length}/150 ký tự, tối thiểu 15`} required>
            <input id={fid("title")} className={inputClass} value={values.title} maxLength={150} onChange={(e) => set("title", e.target.value)} {...invalid("title")} />
          </Field>
          <Field label="Mô tả" htmlFor={fid("description")} error={errors.description} hint={`${values.description.trim().length}/5000 ký tự, tối thiểu 30`} required>
            <textarea
              id={fid("description")}
              className={`${inputClass} min-h-40 py-2`}
              value={values.description}
              maxLength={5000}
              onChange={(e) => set("description", e.target.value)}
              {...invalid("description")}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-md border border-border bg-surface p-4 sm:p-6">
        <h2 className="text-h4 font-bold">Giá và đặc điểm</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field
            label={values.transactionType === "RENT" ? "Giá thuê mỗi tháng (đồng)" : "Giá bán (đồng)"}
            htmlFor={fid("price")}
            error={errors.price}
            hint={!values.negotiable && priceNumber ? `= ${formatPrice(priceNumber, unit)}` : undefined}
            className="sm:col-span-2"
          >
            <input
              id={fid("price")}
              className={inputClass}
              inputMode="numeric"
              value={values.price}
              disabled={values.negotiable}
              placeholder="Ví dụ 4500000000"
              onChange={(e) => set("price", e.target.value.replace(/[^\d.\s]/g, ""))}
              {...invalid("price")}
            />
            <label className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={values.negotiable} onChange={(e) => set("negotiable", e.target.checked)} className="size-5 accent-action" />
              Giá thoả thuận
            </label>
          </Field>
          <Field label="Diện tích (m²)" htmlFor={fid("areaM2")} error={errors.areaM2} required>
            <input id={fid("areaM2")} className={inputClass} inputMode="decimal" value={values.areaM2} onChange={(e) => set("areaM2", e.target.value)} {...invalid("areaM2")} />
          </Field>
          <div className="hidden lg:block" />
          {(
            [
              ["bedrooms", "Phòng ngủ", "numeric"],
              ["bathrooms", "Phòng tắm / WC", "numeric"],
              ["floors", "Số tầng", "numeric"],
              ["frontageM", "Mặt tiền (m)", "decimal"],
              ["roadWidthM", "Đường vào (m)", "decimal"],
            ] as const
          ).map(([name, label, mode]) => (
            <Field key={name} label={label} htmlFor={fid(name)} error={errors[name]}>
              <input id={fid(name)} className={inputClass} inputMode={mode} value={values[name]} onChange={(e) => set(name, e.target.value)} {...invalid(name)} />
            </Field>
          ))}
          {(
            [
              ["direction", "Hướng nhà", options.directions],
              ["furniture", "Nội thất", options.furnitures],
              ["legalStatus", "Pháp lý", options.legalStatuses],
            ] as const
          ).map(([name, label, list]) => (
            <Field key={name} label={label} htmlFor={fid(name)} error={errors[name]}>
              <select id={fid(name)} className={inputClass} value={values[name]} onChange={(e) => set(name, e.target.value)}>
                <option value="">Không chọn</option>
                {list.map((option) => (
                  <option key={option.code} value={option.code}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          ))}
        </div>
      </section>

      <section className="rounded-md border border-border bg-surface p-4 sm:p-6">
        <h2 className="text-h4 font-bold">Hình ảnh</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Tối đa {MAX_IMAGES} ảnh JPG, PNG hoặc WebP, mỗi ảnh không quá 10 MB. Ảnh đầu tiên là ảnh đại diện.
        </p>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {images.map((image, index) => (
            <li key={image.uploadId} className="overflow-hidden rounded-sm border border-border bg-surface-muted">
              <div className="relative aspect-[4/3]">
                <Image src={image.url} alt={`Ảnh ${index + 1}`} fill sizes="200px" className="object-cover" unoptimized />
                {index === 0 ? (
                  <span className="absolute left-2 top-2 rounded-full bg-surface px-2 text-caption font-bold">Ảnh đại diện</span>
                ) : null}
              </div>
              <div className="flex justify-between">
                <button type="button" aria-label={`Đưa ảnh ${index + 1} lên trước`} disabled={index === 0} onClick={() => move(index, -1)} className="inline-flex size-11 items-center justify-center disabled:opacity-30">
                  <ArrowLeft size={20} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Xoá ảnh ${index + 1}`} onClick={() => setImages((list) => list.filter((_, i) => i !== index))} className="inline-flex size-11 items-center justify-center text-danger">
                  <Trash2 size={20} aria-hidden="true" />
                </button>
                <button type="button" aria-label={`Đưa ảnh ${index + 1} ra sau`} disabled={index === images.length - 1} onClick={() => move(index, 1)} className="inline-flex size-11 items-center justify-center disabled:opacity-30">
                  <ArrowRight size={20} aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <li key={`uploading-${i}`} className="flex aspect-[4/3] items-center justify-center rounded-sm border border-dashed border-border-input text-sm text-text-secondary">
              <LoaderCircle size={20} className="mr-2 animate-spin" aria-hidden="true" /> Đang tải…
            </li>
          ))}
          {images.length + uploading < MAX_IMAGES ? (
            <li>
              <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-action-border text-action-hover hover:bg-action-soft">
                <ImagePlus size={24} aria-hidden="true" />
                <span className="text-sm font-medium">Thêm ảnh</span>
                <input
                  type="file"
                  accept={ACCEPTED_TYPES.join(",")}
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    void addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            </li>
          ) : null}
        </ul>
      </section>

      <section className="rounded-md border border-border bg-surface p-4 sm:p-6">
        <h2 className="text-h4 font-bold">Liên hệ</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Tên liên hệ" htmlFor={fid("contactName")} error={errors.contactName} required>
            <input id={fid("contactName")} className={inputClass} autoComplete="name" value={values.contactName} maxLength={100} onChange={(e) => set("contactName", e.target.value)} {...invalid("contactName")} />
          </Field>
          <Field label="Số điện thoại" htmlFor={fid("contactPhone")} error={errors.contactPhone} required>
            <input id={fid("contactPhone")} className={inputClass} type="tel" autoComplete="tel" value={values.contactPhone} onChange={(e) => set("contactPhone", e.target.value)} {...invalid("contactPhone")} />
          </Field>
        </div>
      </section>

      <div className="sticky bottom-0 -mx-4 flex flex-col gap-3 border-t border-border bg-surface px-4 py-3 sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-end sm:border-0 sm:bg-transparent sm:p-0">
        {isDraft ? (
          <p className="text-sm text-text-secondary sm:mr-auto">
            {freeRemaining > 0
              ? `Còn ${freeRemaining} lượt đăng tin thường miễn phí trong tháng này. Muốn đăng tin VIP: lưu nháp rồi chọn Đăng tin trong Quản lý tin.`
              : "Đã hết lượt miễn phí tháng này: tin thường trả phí từ ví (hoặc lượt gói nếu có)."}
          </p>
        ) : null}
        <Link href="/quan-ly-tin" className={buttonSecondary}>
          Huỷ
        </Link>
        {isDraft ? (
          <>
            <button type="button" className={buttonSecondary} disabled={busy} onClick={() => void save(false)}>
              {saving === "draft" ? "Đang lưu…" : "Lưu nháp"}
            </button>
            <button type="submit" className={buttonPrimary} disabled={busy}>
              {saving === "publish" ? "Đang đăng…" : "Đăng tin"}
            </button>
          </>
        ) : (
          <button type="submit" className={buttonPrimary} disabled={busy}>
            {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </button>
        )}
      </div>
    </form>
  );
}
