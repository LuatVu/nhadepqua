"use client";

import { CircleUserRound } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage, type ApiErrorBody } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { notifySessionChanged } from "../auth/use-signed-in-user";
import { ACCEPTED_TYPES, uploadImage } from "../uploads/upload-image";

/** Name, contact phone and avatar (UC-PROFILE-01). */
export function ProfileForm({ me }: { me: Schemas["MeDto"] }) {
  const router = useRouter();
  const id = useId();
  const [displayName, setDisplayName] = useState(me.displayName);
  const [phone, setPhone] = useState(me.phone ?? "");
  const [avatarUrl, setAvatarUrl] = useState(me.avatarUrl);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function update(body: Schemas["UpdateMeBody"], done: string) {
    setBusy(true);
    setErrors({});
    setMessage(null);
    try {
      const result = await bff.PATCH("/api/v1/me", { body });
      if (!result.data) {
        const fields = (result.error as ApiErrorBody).error?.details?.fields ?? [];
        setErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
        setMessage({ tone: "error", text: errorMessage(result.error) });
        return;
      }
      setAvatarUrl(result.data.data.avatarUrl);
      setPhone(result.data.data.phone ?? "");
      setMessage({ tone: "success", text: done });
      // The header shows the name from the session hint cookie; it changes at next sign-in.
      document.cookie = `ndq_user=${encodeURIComponent(result.data.data.displayName)}; path=/; max-age=${30 * 86400}; samesite=lax`;
      notifySessionChanged();
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "Không kết nối được, vui lòng thử lại." });
    } finally {
      setBusy(false);
    }
  }

  async function changeAvatar(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadImage(file, "AVATAR");
      await update({ avatarUploadId: uploaded.uploadId }, "Đã đổi ảnh đại diện.");
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void update({ displayName, phone: phone.trim() ? phone : null }, "Đã lưu thông tin.");
      }}
    >
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="flex items-center gap-4">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-full bg-surface-muted">
          {avatarUrl ? (
            <Image src={avatarUrl} alt="Ảnh đại diện" fill sizes="80px" className="object-cover" unoptimized />
          ) : (
            <CircleUserRound className="size-full p-3 text-text-secondary" aria-hidden="true" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <label className={`${buttonSecondary} cursor-pointer`}>
            Đổi ảnh
            <input
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              className="sr-only"
              disabled={busy}
              onChange={(e) => {
                void changeAvatar(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {avatarUrl ? (
            <button type="button" className={buttonSecondary} disabled={busy} onClick={() => void update({ avatarUploadId: null }, "Đã gỡ ảnh đại diện.")}>
              Gỡ ảnh
            </button>
          ) : null}
        </div>
      </div>
      <Field label="Tên hiển thị" htmlFor={`${id}-name`} error={errors.displayName} required>
        <input id={`${id}-name`} className={inputClass} value={displayName} maxLength={100} onChange={(e) => setDisplayName(e.target.value)} aria-invalid={Boolean(errors.displayName)} />
      </Field>
      <Field label="Số điện thoại liên hệ" htmlFor={`${id}-phone`} error={errors.phone} hint="Điền sẵn vào tin đăng mới.">
        <input id={`${id}-phone`} type="tel" autoComplete="tel" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={Boolean(errors.phone)} />
      </Field>
      {me.email ? <p className="text-sm text-text-secondary">Email: {me.email}</p> : null}
      <div>
        <button type="submit" className={buttonPrimary} disabled={busy}>
          {busy ? "Đang lưu…" : "Lưu thông tin"}
        </button>
      </div>
    </form>
  );
}
