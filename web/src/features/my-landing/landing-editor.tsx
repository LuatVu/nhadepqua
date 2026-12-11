"use client";

import { ExternalLink, Save, Send } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Notice, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorMessage } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { ImageField, type EditorImage } from "./image-field";
import { LandingPayDialog, type LandingFee } from "./landing-pay-dialog";
import { PointPicker, type Point } from "./point-picker";
import { SectionsEditor, sectionFromDto, sectionToBody, type SectionDraft } from "./section-editor";

type Detail = Schemas["MyLandingDetailDto"];
type Body = Schemas["LandingPageBody"];
type Kind = Body["kind"];
type ProjectStatus = NonNullable<Body["projectStatus"]>;
type Place = { code: string; name: string };

const KINDS: { kind: Kind; label: string; hint: string }[] = [
  { kind: "PROJECT", label: "Trang dự án", hint: "Giới thiệu một dự án; người đăng tin gắn tin vào dự án." },
  { kind: "AGENT_PAGE", label: "Trang môi giới", hint: "Trang cá nhân, tự hiện các tin bạn đang đăng. Mỗi tài khoản 1 trang." },
  { kind: "BUSINESS_PAGE", label: "Trang doanh nghiệp", hint: "Giới thiệu công ty, các dự án và tin đang đăng. Mỗi tài khoản 1 trang." },
];

const PROJECT_STATUSES: { code: ProjectStatus; label: string }[] = [
  { code: "UPCOMING", label: "Sắp mở bán" },
  { code: "SELLING", label: "Đang mở bán" },
  { code: "HANDED_OVER", label: "Đã bàn giao" },
];

interface Values {
  kind: Kind;
  title: string;
  summary: string;
  provinceCode: string;
  wardCode: string;
  address: string;
  contactPhone: string;
  zaloPhone: string;
  point: Point | null;
  mapLink: string;
  cover: EditorImage | null;
  avatar: EditorImage | null;
  investor: string;
  propertyTypes: string[];
  scale: string;
  priceFrom: string;
  projectStatus: ProjectStatus | "";
  sections: SectionDraft[];
}

const imageOf = (ref: Detail["cover"]): EditorImage | null => (ref?.uploadId ? { uploadId: ref.uploadId, url: ref.url, caption: "" } : null);

function initialValues(page: Detail | null, kind: Kind): Values {
  return {
    kind: (page?.kind as Kind) ?? kind,
    title: page?.title ?? "",
    summary: page?.summary ?? "",
    provinceCode: page?.provinceCode ?? "",
    wardCode: page?.wardCode ?? "",
    address: page?.address ?? "",
    contactPhone: page?.contactPhone ?? "",
    zaloPhone: page?.zaloPhone ?? "",
    point: page?.point ?? null,
    mapLink: "",
    cover: imageOf(page?.cover ?? null),
    avatar: imageOf(page?.avatar ?? null),
    investor: page?.investor ?? "",
    propertyTypes: page?.propertyTypes ?? [],
    scale: page?.scale ?? "",
    priceFrom: page?.priceFrom ? String(page.priceFrom) : "",
    projectStatus: (page?.projectStatus as ProjectStatus | null) ?? "",
    sections: page?.sections.map(sectionFromDto) ?? [],
  };
}

function toBody(v: Values): Body {
  const project = v.kind === "PROJECT";
  const digits = v.priceFrom.replace(/\D/g, "");
  return {
    kind: v.kind,
    title: v.title.trim(),
    summary: v.summary.trim() || null,
    provinceCode: v.provinceCode || null,
    wardCode: v.wardCode || null,
    address: v.address.trim() || null,
    contactPhone: v.contactPhone.trim() || null,
    zaloPhone: v.zaloPhone.trim() || null,
    // A pasted Google Maps link wins: the server reads the point from it.
    ...(v.mapLink.trim() ? { mapLink: v.mapLink.trim() } : { latitude: v.point?.latitude ?? null, longitude: v.point?.longitude ?? null }),
    coverUploadId: v.cover?.uploadId ?? null,
    avatarUploadId: project ? null : (v.avatar?.uploadId ?? null),
    investor: project ? v.investor.trim() || null : null,
    propertyTypes: project ? v.propertyTypes : [],
    scale: project ? v.scale.trim() || null : null,
    priceFrom: project && digits ? Number(digits) : null,
    projectStatus: project && v.projectStatus ? v.projectStatus : null,
    sections: v.sections.map(sectionToBody),
  };
}

/**
 * The landing page builder (UC-PROJECT-02, desktop only, Q7): general information, map
 * position, the blocks, then save (free) and publish (fee of the page kind, L10).
 */
export function LandingEditor({
  page,
  initialKind = "PROJECT",
  provinces,
  initialWards,
  propertyTypes,
  fees,
  spendable,
  openPublish = false,
}: {
  page: Detail | null;
  /** Just created with "Lưu và xuất bản": open the payment dialog */
  openPublish?: boolean;
  initialKind?: Kind;
  provinces: Place[];
  initialWards: Place[];
  propertyTypes: { code: string; label: string }[];
  fees: LandingFee[];
  spendable: number;
}) {
  const router = useRouter();
  const id = useId();
  const [values, setValues] = useState(() => initialValues(page, initialKind));
  const [wards, setWards] = useState(initialWards);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [paying, setPaying] = useState(() => openPublish && page?.status.code === "DRAFT");
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((v) => ({ ...v, [key]: value }));
  const project = values.kind === "PROJECT";
  const kindEditable = page ? page.kindEditable : true;
  const status = page?.status.code;

  async function changeProvince(code: string) {
    setValues((v) => ({ ...v, provinceCode: code, wardCode: "" }));
    setWards([]);
    if (!code) return;
    const response = await fetch(`/api/catalog/provinces/${code}/wards`).catch(() => null);
    const json = (await response?.json().catch(() => null)) as { data?: Place[] } | null;
    setWards(json?.data ?? []);
  }

  /** Saves; returns the page id, or null when the API refused it. */
  async function save(): Promise<string | null> {
    if (values.title.trim().length < 3) {
      setFieldErrors({ title: "Nhập tên trang (ít nhất 3 ký tự)." });
      return null;
    }
    setBusy(true);
    setMessage(null);
    setFieldErrors({});
    try {
      const body = toBody(values);
      const result = page
        ? await bff.PUT("/api/v1/me/landing-pages/{id}", { params: { path: { id: page.id } }, body })
        : await bff.POST("/api/v1/me/landing-pages", { body });
      if (!result.data) {
        const fields = (result.error as { error?: { details?: { fields?: { field: string; message: string }[] } } } | undefined)?.error?.details?.fields;
        if (fields) setFieldErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
        setMessage({ tone: "error", text: errorMessage(result.error) });
        return null;
      }
      set("mapLink", "");
      if (result.data.data.point) set("point", result.data.data.point);
      return result.data.data.id;
    } catch {
      setMessage({ tone: "error", text: "Không kết nối được, vui lòng thử lại." });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveOnly() {
    const saved = await save();
    if (!saved) return;
    if (!page) {
      router.replace(`/landing-page/${saved}?moi=1`);
      return;
    }
    setMessage({ tone: "success", text: status === "PUBLISHED" ? "Đã lưu. Trang công khai đã cập nhật." : "Đã lưu bản nháp." });
    router.refresh();
  }

  async function saveAndPublish() {
    const saved = await save();
    if (!saved) return;
    if (!page) {
      router.replace(`/landing-page/${saved}?xuat-ban=1`);
      return;
    }
    setPaying(true);
  }

  return (
    <div className="flex flex-col gap-4">
      {page?.status.code === "REMOVED" ? (
        <Notice tone="error">Trang đã bị gỡ do vi phạm: {page.removalNote}. Không thể sửa hoặc gia hạn.</Notice>
      ) : null}
      {page && page.missingToPublish.length > 0 && status === "DRAFT" ? (
        <Notice>Cần điền trước khi xuất bản: {page.missingToPublish.join(", ")}.</Notice>
      ) : null}

      <section className="rounded-md border border-border bg-surface p-5">
        <h2 className="text-h4 font-bold">Loại trang</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {KINDS.map((k) => (
            <label
              key={k.kind}
              className={`flex cursor-pointer flex-col gap-1 rounded-sm border p-3 ${values.kind === k.kind ? "border-action bg-action-soft" : "border-border"} ${
                kindEditable ? "" : "cursor-not-allowed opacity-60"
              }`}
            >
              <span className="flex items-center gap-2 font-medium">
                <input
                  type="radio"
                  name="kind"
                  checked={values.kind === k.kind}
                  disabled={!kindEditable}
                  onChange={() => set("kind", k.kind)}
                  className="size-4 accent-action"
                />
                {k.label}
              </span>
              <span className="text-sm text-text-secondary">{k.hint}</span>
            </label>
          ))}
        </div>
        {!kindEditable ? <p className="mt-2 text-sm text-text-muted">Trang đã xuất bản nên không đổi được loại.</p> : null}
      </section>

      <section className="rounded-md border border-border bg-surface p-5">
        <h2 className="text-h4 font-bold">Thông tin chung</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <Field label={project ? "Tên dự án" : values.kind === "AGENT_PAGE" ? "Tên của bạn" : "Tên doanh nghiệp"} htmlFor={`${id}-title`} error={fieldErrors.title} required className="md:col-span-2">
            <input id={`${id}-title`} value={values.title} maxLength={150} onChange={(e) => set("title", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Mô tả ngắn" htmlFor={`${id}-summary`} error={fieldErrors.summary} hint="Hiện trên thẻ trang và kết quả tìm kiếm (tối đa 300 ký tự)." className="md:col-span-2">
            <textarea id={`${id}-summary`} rows={2} value={values.summary} maxLength={300} onChange={(e) => set("summary", e.target.value)} className={inputClass} />
          </Field>
          <ImageField label="Ảnh bìa (bắt buộc để xuất bản)" image={values.cover} onChange={(image) => set("cover", image)} />
          {project ? null : (
            <ImageField
              label={values.kind === "AGENT_PAGE" ? "Ảnh đại diện" : "Logo"}
              aspect="aspect-square max-w-48"
              image={values.avatar}
              onChange={(image) => set("avatar", image)}
            />
          )}
          <Field label="Tỉnh/thành" htmlFor={`${id}-province`} error={fieldErrors.provinceCode} required>
            <select id={`${id}-province`} value={values.provinceCode} onChange={(e) => void changeProvince(e.target.value)} className={inputClass}>
              <option value="">Chọn tỉnh/thành</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phường/xã" htmlFor={`${id}-ward`} error={fieldErrors.wardCode} required>
            <select id={`${id}-ward`} value={values.wardCode} disabled={!wards.length} onChange={(e) => set("wardCode", e.target.value)} className={inputClass}>
              <option value="">Chọn phường/xã</option>
              {wards.map((w) => (
                <option key={w.code} value={w.code}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Địa chỉ" htmlFor={`${id}-address`} error={fieldErrors.address} className="md:col-span-2">
            <input id={`${id}-address`} value={values.address} maxLength={200} onChange={(e) => set("address", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Số điện thoại" htmlFor={`${id}-phone`} error={fieldErrors.contactPhone} required>
            <input id={`${id}-phone`} type="tel" value={values.contactPhone} maxLength={20} onChange={(e) => set("contactPhone", e.target.value)} className={inputClass} />
          </Field>
          <Field label="Số Zalo" htmlFor={`${id}-zalo`} error={fieldErrors.zaloPhone}>
            <input id={`${id}-zalo`} type="tel" value={values.zaloPhone} maxLength={20} onChange={(e) => set("zaloPhone", e.target.value)} className={inputClass} />
          </Field>
        </div>
      </section>

      {project ? (
        <section className="rounded-md border border-border bg-surface p-5">
          <h2 className="text-h4 font-bold">Thông tin dự án</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <Field label="Chủ đầu tư" htmlFor={`${id}-investor`} error={fieldErrors.investor}>
              <input id={`${id}-investor`} value={values.investor} maxLength={150} onChange={(e) => set("investor", e.target.value)} className={inputClass} />
            </Field>
            <Field label="Tình trạng" htmlFor={`${id}-status`} error={fieldErrors.projectStatus}>
              <select id={`${id}-status`} value={values.projectStatus} onChange={(e) => set("projectStatus", e.target.value as ProjectStatus | "")} className={inputClass}>
                <option value="">Chưa chọn</option>
                {PROJECT_STATUSES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quy mô" htmlFor={`${id}-scale`} error={fieldErrors.scale} hint="Ví dụ: 12 ha · 1.200 căn">
              <input id={`${id}-scale`} value={values.scale} maxLength={100} onChange={(e) => set("scale", e.target.value)} className={inputClass} />
            </Field>
            <Field label="Giá từ (đồng)" htmlFor={`${id}-price`} error={fieldErrors.priceFrom}>
              <input
                id={`${id}-price`}
                inputMode="numeric"
                value={values.priceFrom ? Number(values.priceFrom.replace(/\D/g, "")).toLocaleString("vi-VN") : ""}
                onChange={(e) => set("priceFrom", e.target.value.replace(/\D/g, ""))}
                className={inputClass}
              />
            </Field>
            <fieldset className="md:col-span-2">
              <legend className="text-sm font-medium text-text-secondary">Loại hình</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                {propertyTypes.map((t) => {
                  const on = values.propertyTypes.includes(t.code);
                  return (
                    <label key={t.code} className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm ${on ? "border-action bg-action-soft" : "border-border"}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => set("propertyTypes", on ? values.propertyTypes.filter((c) => c !== t.code) : [...values.propertyTypes, t.code].slice(0, 6))}
                        className="size-4 accent-action"
                      />
                      {t.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </section>
      ) : null}

      <section className="rounded-md border border-border bg-surface p-5">
        <h2 className="text-h4 font-bold">Vị trí trên bản đồ</h2>
        <p className="mt-1 text-sm text-text-secondary">Bấm vào bản đồ hoặc kéo ghim tới đúng vị trí. Hoặc dán link Google Maps của địa điểm.</p>
        <div className="mt-3 flex flex-col gap-3">
          <PointPicker
            point={values.point}
            onChange={(point) => setValues((v) => ({ ...v, point, mapLink: "" }))}
          />
          <Field label="Link Google Maps" htmlFor={`${id}-maplink`} error={fieldErrors.mapLink} hint="Vị trí được đọc từ link khi lưu.">
            <input
              id={`${id}-maplink`}
              value={values.mapLink}
              maxLength={2000}
              placeholder="https://www.google.com/maps/place/..."
              onChange={(e) => set("mapLink", e.target.value)}
              className={inputClass}
            />
          </Field>
          {values.point ? (
            <div className="flex items-center gap-3 text-sm text-text-secondary">
              <span className="tabular-nums">
                {values.point.latitude}, {values.point.longitude}
              </span>
              <button type="button" onClick={() => set("point", null)} className="font-medium text-action-hover hover:underline">
                Bỏ vị trí
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-h4 font-bold">Nội dung trang</h2>
        {fieldErrors.sections ? <Notice tone="error">{fieldErrors.sections}</Notice> : null}
        <SectionsEditor sections={values.sections} onChange={(sections) => set("sections", sections)} />
      </section>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-bg px-1 py-3">
        {page && status !== "DRAFT" && status !== "REMOVED" ? (
          <Link href={page.path} target="_blank" className={buttonSecondary}>
            <ExternalLink size={18} aria-hidden="true" />
            Xem trang
          </Link>
        ) : null}
        <button type="button" onClick={() => void saveOnly()} disabled={busy || status === "REMOVED"} className={buttonSecondary}>
          <Save size={18} aria-hidden="true" />
          {busy ? "Đang lưu..." : status === "PUBLISHED" || status === "EXPIRED" ? "Lưu thay đổi" : "Lưu nháp"}
        </button>
        {!page || status === "DRAFT" ? (
          <button type="button" onClick={() => void saveAndPublish()} disabled={busy} className={buttonPrimary}>
            <Send size={18} aria-hidden="true" />
            Lưu và xuất bản
          </button>
        ) : null}
      </div>

      {paying && page ? (
        <LandingPayDialog
          id={page.id}
          action="publish"
          fee={fees.find((f) => f.kind.code === values.kind)}
          spendable={spendable}
          onClose={() => setPaying(false)}
          onDone={(text) => {
            setPaying(false);
            setMessage({ tone: "success", text });
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
