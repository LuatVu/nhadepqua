"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage, type ApiErrorBody } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { ACCEPTED_TYPES, uploadPublicImage, type UploadPurpose } from "../uploads/upload-file";

type Profile = Schemas["DesignerProfileDto"];
type Province = Schemas["ProvinceDto"];
type Body = Schemas["UpdateDesignerProfileBody"];

const nullIfEmpty = (value: string) => value.trim() || null;
const numberOrNull = (value: string) => (value.trim() ? Number(value) : null);

/** Designer profile (UC-DESIGN-07): introduction, contacts, offices, cover and team photos. */
export function ProfileEditor({ profile: initial, provinces }: { profile: Profile; provinces: Province[] }) {
  const id = useId();
  const [profile, setProfile] = useState(initial);
  const [values, setValues] = useState({
    displayName: initial.displayName,
    bio: initial.bio ?? "",
    contactPhone: initial.contactPhone ?? "",
    zaloPhone: initial.zaloPhone ?? "",
    contactEmail: initial.contactEmail ?? "",
    website: initial.website ?? "",
    offices: initial.offices.join("\n"),
    workingHours: initial.workingHours ?? "",
    foundedYear: initial.foundedYear ? String(initial.foundedYear) : "",
    teamSize: initial.teamSize ? String(initial.teamSize) : "",
  });
  const [areas, setAreas] = useState<string[]>(initial.serviceProvinces.map((p) => p.code));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: event.target.value }));

  async function patch(body: Body, done: string) {
    setBusy("save");
    setMessage(null);
    setErrors({});
    const result = await bff.PATCH("/api/v1/me/designer-profile", { body }).catch(() => null);
    setBusy(null);
    if (!result?.data) {
      const fields = (result?.error as ApiErrorBody | undefined)?.error?.details?.fields ?? [];
      setErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
      setMessage({ tone: "error", text: errorMessage(result?.error) });
      return;
    }
    setProfile(result.data.data);
    setMessage({ tone: "success", text: done });
  }

  async function saveInfo(event: React.FormEvent) {
    event.preventDefault();
    await patch(
      {
        displayName: values.displayName.trim(),
        bio: nullIfEmpty(values.bio),
        contactPhone: nullIfEmpty(values.contactPhone),
        zaloPhone: nullIfEmpty(values.zaloPhone),
        contactEmail: nullIfEmpty(values.contactEmail),
        website: nullIfEmpty(values.website),
        offices: values.offices.split("\n").map((line) => line.trim()).filter(Boolean),
        workingHours: nullIfEmpty(values.workingHours),
        foundedYear: numberOrNull(values.foundedYear),
        teamSize: numberOrNull(values.teamSize),
        serviceProvinceCodes: areas,
      },
      "Đã lưu hồ sơ.",
    );
  }

  async function uploadTo(purpose: UploadPurpose, file: File) {
    setBusy(purpose);
    setMessage(null);
    try {
      const uploaded = await uploadPublicImage(file, purpose);
      if (purpose === "PROFILE_GALLERY") {
        const result = await bff.POST("/api/v1/me/designer-profile/photos", { body: { uploadId: uploaded.uploadId, caption: null } });
        if (!result.data) throw new Error(errorMessage(result.error));
        const photo = result.data.data;
        setProfile((p) => ({ ...p, gallery: [...p.gallery, photo] }));
      } else {
        await patch(purpose === "AVATAR" ? { avatarUploadId: uploaded.uploadId } : { coverUploadId: uploaded.uploadId }, "Đã đổi ảnh.");
      }
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto(photoId: string) {
    const result = await bff.DELETE("/api/v1/me/designer-profile/photos/{photoId}", { params: { path: { photoId } } }).catch(() => null);
    if (!result?.response.ok) {
      setMessage({ tone: "error", text: errorMessage(result?.error) });
      return;
    }
    setProfile((p) => ({ ...p, gallery: p.gallery.filter((photo) => photo.id !== photoId) }));
  }

  const field = (name: string) => `${id}-${name}`;
  const text = (name: keyof typeof values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Field label={label} htmlFor={field(name)} error={errors[name]} hint={hint}>
      <input id={field(name)} value={values[name]} onChange={set(name)} className={inputClass} aria-invalid={errors[name] ? true : undefined} {...props} />
    </Field>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1-sm font-bold">Hồ sơ nhà thiết kế</h1>
        <Link href={profile.path} className={buttonSecondary}>
          Xem trang hồ sơ
        </Link>
      </div>

      <section aria-labelledby={field("images")} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <h2 id={field("images")} className="text-h4 font-bold">
          Ảnh đại diện và ảnh bìa
        </h2>
        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="relative size-20 overflow-hidden rounded-full bg-surface-muted">
              {profile.avatarUrl ? <Image src={profile.avatarUrl} alt="" fill sizes="80px" className="object-cover" unoptimized /> : null}
            </div>
            <PickButton label="Đổi ảnh đại diện" busy={busy === "AVATAR"} onPick={(file) => void uploadTo("AVATAR", file)} />
          </div>
          <div className="flex min-w-64 flex-1 items-center gap-3">
            <div className="relative aspect-[4/1] flex-1 overflow-hidden rounded-sm bg-action-soft">
              {profile.coverUrl ? <Image src={profile.coverUrl} alt="" fill sizes="600px" className="object-cover" unoptimized /> : null}
            </div>
            <PickButton label="Đổi ảnh bìa" busy={busy === "PROFILE_COVER"} onPick={(file) => void uploadTo("PROFILE_COVER", file)} />
          </div>
        </div>
        <p className="text-sm text-text-muted">Ảnh bìa nên là ảnh đội ngũ hoặc văn phòng, khổ ngang (tỷ lệ 4:1).</p>
      </section>

      <form onSubmit={(event) => void saveInfo(event)} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <h2 className="text-h4 font-bold">Giới thiệu và liên hệ</h2>
        {text("displayName", "Tên hiển thị", { required: true, maxLength: 120 })}
        <Field label="Giới thiệu" htmlFor={field("bio")} error={errors.bio}>
          <textarea id={field("bio")} rows={5} maxLength={5000} value={values.bio} onChange={set("bio")} className={`${inputClass} py-2`} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("contactPhone", "Hotline", { inputMode: "tel" })}
          {text("zaloPhone", "Số Zalo", { inputMode: "tel" })}
          {text("contactEmail", "Email", { type: "email", maxLength: 200 })}
          {text("website", "Website", { type: "url", maxLength: 300, placeholder: "https://" })}
          {text("workingHours", "Giờ làm việc", { maxLength: 120, placeholder: "Thứ 2 – Thứ 7, 8:00 – 17:30" })}
          <div className="grid grid-cols-2 gap-4">
            {text("foundedYear", "Năm thành lập", { inputMode: "numeric" })}
            {text("teamSize", "Số thành viên", { inputMode: "numeric" })}
          </div>
        </div>
        <Field label="Văn phòng" htmlFor={field("offices")} error={errors.offices} hint="Mỗi dòng một địa chỉ, tối đa 5.">
          <textarea id={field("offices")} rows={3} value={values.offices} onChange={set("offices")} className={`${inputClass} py-2`} />
        </Field>
        <fieldset>
          <legend className="text-sm font-medium text-text-secondary">Khu vực nhận thiết kế</legend>
          <div className="mt-2 grid max-h-56 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto rounded-sm border border-border p-3 sm:grid-cols-3 lg:grid-cols-4">
            {provinces.map((province) => (
              <label key={province.code} className="flex min-h-9 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={areas.includes(province.code)}
                  onChange={(event) =>
                    setAreas((list) => (event.target.checked ? [...list, province.code] : list.filter((c) => c !== province.code)))
                  }
                  className="size-4 accent-action"
                />
                {province.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex justify-end">
          <button type="submit" disabled={busy !== null} className={buttonPrimary}>
            {busy === "save" ? "Đang lưu…" : "Lưu hồ sơ"}
          </button>
        </div>
      </form>

      <section aria-labelledby={field("gallery")} className="flex flex-col gap-3 rounded-md border border-border bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id={field("gallery")} className="text-h4 font-bold">
            Ảnh đội ngũ và văn phòng ({profile.gallery.length})
          </h2>
          <span className="text-sm text-text-muted">Tối đa 20 ảnh.</span>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {profile.gallery.map((photo) => (
            <li key={photo.id} className="relative aspect-[4/3] overflow-hidden rounded-sm bg-surface-muted">
              <Image src={photo.url} alt={photo.caption ?? ""} fill sizes="220px" className="object-cover" unoptimized />
              <button
                type="button"
                onClick={() => void removePhoto(photo.id)}
                aria-label="Xoá ảnh"
                className="absolute right-2 top-2 inline-flex size-9 items-center justify-center rounded-full bg-surface text-danger shadow-card"
              >
                <Trash2 size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
          <li>
            <PickButton label="Thêm ảnh" busy={busy === "PROFILE_GALLERY"} onPick={(file) => void uploadTo("PROFILE_GALLERY", file)} tile />
          </li>
        </ul>
      </section>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
    </div>
  );
}

function PickButton({ label, busy, onPick, tile }: { label: string; busy: boolean; onPick: (file: File) => void; tile?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className={
          tile
            ? "flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-action-border font-medium text-action-hover hover:bg-action-soft"
            : buttonSecondary
        }
      >
        <ImagePlus size={20} aria-hidden="true" />
        {busy ? "Đang tải…" : label}
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file);
          event.target.value = "";
        }}
      />
    </>
  );
}
