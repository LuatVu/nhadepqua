"use client";

import { MessageSquareText, Phone, X } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, inputClass } from "@/components/form";
import type { Schemas } from "@/lib/api/client";
import type { LandingKind } from "@/lib/api/public";
import { zaloHref } from "./landing-format";

type Need = Schemas["CreateLeadBody"]["need"];

const NEEDS: { code: Need; label: string }[] = [
  { code: "BUY", label: "Mua" },
  { code: "RENT", label: "Thuê" },
  { code: "ADVICE", label: "Tư vấn chung" },
];

interface PageRef {
  kind: LandingKind;
  publicId: number;
}

/** Consultation request (UC-PROJECT-04): no sign-in; the owner sees it under "Khách đăng ký". */
export function LeadForm({ page, compact = false }: { page: PageRef; compact?: boolean }) {
  const id = useId();
  const [need, setNeed] = useState<Need>("BUY");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      fullName: String(form.get("fullName") ?? "").trim(),
      phone: String(form.get("phone") ?? "").trim(),
      need,
      message: String(form.get("message") ?? "").trim() || null,
      consent: form.get("consent") === "on",
      website: String(form.get("website") ?? ""),
    };
    const errors: Record<string, string> = {};
    if (body.fullName.length < 2) errors.fullName = "Nhập họ tên.";
    if (!/^[+\d][\d\s.-]{8,}$/.test(body.phone)) errors.phone = "Nhập số điện thoại.";
    if (!body.consent) errors.consent = "Cần đồng ý để chủ trang liên hệ lại.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setBusy(true);
    setError(null);
    const response = await fetch(`/api/landing/${page.kind}/${page.publicId}/leads`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setBusy(false);
    if (response?.ok) {
      setDone(true);
      return;
    }
    const payload = (await response?.json().catch(() => null)) as
      | { error?: { message?: string; details?: { fields?: { field: string; message: string }[] } } }
      | null;
    const fields = payload?.error?.details?.fields;
    if (fields?.length) setFieldErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
    setError(payload?.error?.message ?? "Chưa gửi được, vui lòng thử lại.");
  }

  if (done) {
    return <Notice tone="success">Đã gửi đăng ký. Chủ trang sẽ liên hệ lại với bạn sớm.</Notice>;
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field label="Họ tên" htmlFor={`${id}-name`} error={fieldErrors.fullName} required>
        <input id={`${id}-name`} name="fullName" autoComplete="name" maxLength={100} className={inputClass} />
      </Field>
      <Field label="Số điện thoại" htmlFor={`${id}-phone`} error={fieldErrors.phone} required>
        <input id={`${id}-phone`} name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={20} className={inputClass} />
      </Field>
      <fieldset>
        <legend className="text-sm font-medium text-text-secondary">Nhu cầu</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {NEEDS.map((option) => (
            <label
              key={option.code}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm ${
                need === option.code ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface"
              }`}
            >
              <input type="radio" name="need" value={option.code} checked={need === option.code} onChange={() => setNeed(option.code)} className="sr-only" />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      {compact ? null : (
        <Field label="Lời nhắn" htmlFor={`${id}-message`} error={fieldErrors.message}>
          <textarea id={`${id}-message`} name="message" rows={3} maxLength={500} className={inputClass} />
        </Field>
      )}
      {/* Left empty by people; bots fill it in. */}
      <div aria-hidden="true" className="hidden">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="flex items-start gap-2 text-sm text-text-secondary">
        <input type="checkbox" name="consent" className="mt-1 size-4" />
        <span>Tôi đồng ý để chủ trang liên hệ lại qua số điện thoại này.</span>
      </label>
      {fieldErrors.consent ? <p className="text-sm text-danger">{fieldErrors.consent}</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <button type="submit" disabled={busy} className={buttonPrimary}>
        {busy ? "Đang gửi..." : "Đăng ký tư vấn"}
      </button>
    </form>
  );
}

/** Phones: a bar fixed at the bottom with call, Zalo and the form in a bottom sheet. */
export function MobileContactBar({ page, phone, zalo }: { page: PageRef; phone: string | null; zalo: string | null }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-border bg-surface p-2 lg:hidden">
        {phone ? (
          <a href={`tel:${phone}`} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-action-border font-medium text-action-hover">
            <Phone size={18} aria-hidden="true" />
            Gọi
          </a>
        ) : null}
        {zalo ? (
          <a
            href={zaloHref(zalo)}
            target="_blank"
            rel="noopener nofollow"
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-sm border border-action-border font-medium text-action-hover"
          >
            <Image src="/brand/icons/zalo.svg" alt="" width={18} height={18} unoptimized />
            Zalo
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 flex-[2] items-center justify-center gap-1.5 rounded-sm bg-action font-medium text-surface"
        >
          <MessageSquareText size={18} aria-hidden="true" />
          Đăng ký tư vấn
        </button>
      </div>
      {open ? (
        <div className="fixed inset-0 z-40 flex items-end bg-hero-overlay lg:hidden" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="max-h-[90vh] w-full overflow-y-auto rounded-t-md bg-surface p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id={titleId} className="text-h4 font-bold">
                Đăng ký tư vấn
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="inline-flex size-11 items-center justify-center">
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            <LeadForm page={page} compact />
          </div>
        </div>
      ) : null}
    </>
  );
}
