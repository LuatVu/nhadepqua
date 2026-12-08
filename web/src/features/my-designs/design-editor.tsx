"use client";

import { Eye, EyeOff, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Field, Notice, buttonDanger, buttonPrimary, buttonSecondary, inputClass } from "@/components/form";
import { bff, errorCode, errorMessage, type ApiErrorBody } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { initialDesignValues, toDesignBody, type DesignFormValues } from "./design-form-values";
import { MediaManager } from "./media-manager";

type MyDesign = Schemas["MyDesignDetailDto"];
type Options = Schemas["DesignOptionsDto"];
type Problem = Schemas["SubmitProblemDto"];

const STEPS = [
  { label: "Nháp", statuses: ["DRAFT", "REJECTED"] },
  { label: "Chờ duyệt", statuses: ["PENDING_REVIEW"] },
  { label: "Hiển thị", statuses: ["APPROVED", "HIDDEN"] },
];

/**
 * One editor for a new design and an existing one (UC-DESIGN-05). A new design is created
 * from the information form first; renders and drawings are added once it exists.
 */
export function DesignEditor({ design: initial, options }: { design: MyDesign | null; options: Options }) {
  const router = useRouter();
  const id = useId();
  const [design, setDesign] = useState<MyDesign | null>(initial);
  const [values, setValues] = useState<DesignFormValues>(() => initialDesignValues(initial, options.houseTypes[0]?.code ?? ""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Problem[]>([]);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Renders and drawings are processed by a worker: check again until they are ready.
  const pending = design?.media.some((m) => m.processingStatus === "PENDING") ?? false;
  useEffect(() => {
    if (!pending || !design) return;
    const timer = setInterval(() => {
      void bff.GET("/api/v1/me/designs/{id}", { params: { path: { id: design.id } } }).then((result) => {
        if (result.data) setDesign(result.data.data);
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [pending, design]);

  const set = (key: keyof DesignFormValues) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setValues((v) => ({ ...v, [key]: event.target.value }));
    setDirty(true);
  };

  function showError(error: unknown) {
    const body = error as ApiErrorBody & { error?: { details?: { problems?: Problem[] } } };
    const fields = body?.error?.details?.fields ?? [];
    setErrors(Object.fromEntries(fields.map((f) => [f.field, f.message])));
    if (errorCode(error) === "DESIGN_INCOMPLETE") setProblems(body.error?.details?.problems ?? []);
    setMessage({ tone: "error", text: errorMessage(error) });
  }

  async function save(): Promise<MyDesign | null> {
    setBusy("save");
    setMessage(null);
    setErrors({});
    const body = toDesignBody(values, design?.coverMediaId ?? null);
    const result = design
      ? await bff.PUT("/api/v1/me/designs/{id}", { params: { path: { id: design.id } }, body }).catch(() => null)
      : await bff.POST("/api/v1/me/designs", { body }).catch(() => null);
    setBusy(null);
    if (!result?.data) {
      showError(result?.error);
      return null;
    }
    const saved = result.data.data;
    setDirty(false);
    if (!design) {
      router.replace(`/thiet-ke/${saved.id}?moi=1`);
      return saved;
    }
    setDesign(saved);
    setProblems([]);
    setMessage({ tone: "success", text: `Đã lưu lúc ${new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}.` });
    return saved;
  }

  async function act(action: "submit" | "hide" | "show") {
    if (!design) return;
    if (action === "submit" && dirty && !(await save())) return;
    setBusy(action);
    setMessage(null);
    const path = { params: { path: { id: design.id } } };
    const result =
      action === "submit"
        ? await bff.POST("/api/v1/me/designs/{id}/submit", path).catch(() => null)
        : action === "hide"
          ? await bff.POST("/api/v1/me/designs/{id}/hide", path).catch(() => null)
          : await bff.POST("/api/v1/me/designs/{id}/show", path).catch(() => null);
    setBusy(null);
    if (!result?.data) {
      showError(result?.error);
      return;
    }
    setDesign(result.data.data);
    setProblems([]);
    const done = { submit: "Đã gửi duyệt. Mẫu hiển thị sau khi quản trị viên duyệt.", hide: "Đã ẩn mẫu khỏi trang.", show: "Mẫu đã hiển thị lại." };
    setMessage({ tone: "success", text: done[action] });
  }

  async function remove() {
    if (!design) return;
    setBusy("delete");
    const result = await bff.DELETE("/api/v1/me/designs/{id}", { params: { path: { id: design.id } } }).catch(() => null);
    setBusy(null);
    if (!result?.response.ok) {
      setConfirmDelete(false);
      showError(result?.error);
      return;
    }
    router.replace("/thiet-ke");
    router.refresh();
  }

  const status = design?.status ?? "DRAFT";
  const actions = design?.actions ?? [];
  const field = (name: string) => `${id}-${name}`;
  const invalid = (name: string) => (errors[name] ? { "aria-invalid": true, "aria-describedby": `${field(name)}-error` } : {});

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1-sm font-bold">{design ? `Sửa mẫu: ${design.title}` : "Đăng mẫu mới"}</h1>
        <ol aria-label="Trạng thái" className="flex flex-wrap gap-2 text-sm">
          {STEPS.map((step, index) => {
            const current = step.statuses.includes(status);
            return (
              <li
                key={step.label}
                aria-current={current ? "step" : undefined}
                className={`rounded-full px-3 py-1 ${current ? "bg-action font-medium text-surface" : "bg-surface-muted text-text-secondary"}`}
              >
                {index + 1} {step.label}
                {current && design && status !== step.statuses[0] ? ` (${design.statusLabel.toLowerCase()})` : ""}
              </li>
            );
          })}
        </ol>
      </div>

      {design?.status === "REJECTED" && design.reviewNote ? (
        <Notice tone="error">
          <strong>Bị từ chối:</strong> {design.reviewNote} Sửa rồi gửi duyệt lại.
        </Notice>
      ) : null}
      {design?.editUnpublishes ? (
        <Notice>Mẫu đang hiển thị. Lưu thay đổi sẽ đưa mẫu về nháp và cần quản trị viên duyệt lại trước khi hiển thị.</Notice>
      ) : null}

      <section aria-labelledby={field("info")} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <h2 id={field("info")} className="text-h4 font-bold">
          Thông tin chung
        </h2>
        <Field label="Tên mẫu" htmlFor={field("title")} error={errors.title} required hint="10 đến 150 ký tự, nói rõ kiểu nhà và điểm nổi bật.">
          <input id={field("title")} value={values.title} onChange={set("title")} maxLength={150} className={inputClass} {...invalid("title")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kiểu nhà" htmlFor={field("houseType")} error={errors.houseType} required>
            <select id={field("houseType")} value={values.houseType} onChange={set("houseType")} className={inputClass}>
              {options.houseTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Phong cách" htmlFor={field("style")} error={errors.style}>
            <select id={field("style")} value={values.style} onChange={set("style")} className={inputClass}>
              <option value="">Chưa chọn</option>
              {options.styles.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Tóm tắt" htmlFor={field("summary")} error={errors.summary} hint="Một câu, hiện dưới tiêu đề và trong kết quả tìm kiếm.">
          <input id={field("summary")} value={values.summary} onChange={set("summary")} maxLength={300} className={inputClass} />
        </Field>
        <Field label="Mô tả" htmlFor={field("description")} error={errors.description} required>
          <textarea
            id={field("description")}
            rows={6}
            value={values.description}
            onChange={set("description")}
            maxLength={10000}
            className={`${inputClass} py-2`}
            {...invalid("description")}
          />
        </Field>
      </section>

      <section aria-labelledby={field("specs")} className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
        <h2 id={field("specs")} className="text-h4 font-bold">
          Thông số
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <NumberField label="Số tầng" name="floors" required values={values} set={set} errors={errors} field={field} />
          <NumberField label="Rộng đất (m)" name="lotWidthM" values={values} set={set} errors={errors} field={field} decimal />
          <NumberField label="Dài đất (m)" name="lotLengthM" values={values} set={set} errors={errors} field={field} decimal />
          <NumberField label="Diện tích sàn (m²)" name="floorAreaM2" values={values} set={set} errors={errors} field={field} decimal />
          <NumberField label="Phòng ngủ" name="bedrooms" values={values} set={set} errors={errors} field={field} />
          <NumberField label="Phòng tắm / WC" name="bathrooms" values={values} set={set} errors={errors} field={field} />
          <NumberField label="Chi phí xây từ (triệu đ)" name="estCostMinMillion" error={errors.estCostMin} values={values} set={set} errors={errors} field={field} />
          <NumberField label="Đến (triệu đ)" name="estCostMaxMillion" error={errors.estCostMax} values={values} set={set} errors={errors} field={field} />
        </div>
      </section>

      {design ? (
        <MediaManager design={design} onChange={setDesign} />
      ) : (
        <Notice>Lưu thông tin trước, sau đó thêm ảnh render và bản vẽ.</Notice>
      )}

      {problems.length > 0 ? (
        <Notice tone="error">
          <p className="font-medium">Chưa gửi duyệt được:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((p) => (
              <li key={`${p.field}-${p.message}`}>{p.message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-surface px-4 py-3 sm:mx-0 sm:rounded-md sm:border">
        {design?.status === "APPROVED" || design?.status === "HIDDEN" ? (
          <Link href={design.path} className="mr-auto text-sm text-action-hover hover:underline">
            Xem trang công khai
          </Link>
        ) : null}
        {actions.includes("DELETE") ? (
          <button type="button" onClick={() => setConfirmDelete(true)} disabled={busy !== null} className={buttonSecondary}>
            <Trash2 size={20} aria-hidden="true" />
            Xoá
          </button>
        ) : null}
        {actions.includes("HIDE") ? (
          <button type="button" onClick={() => void act("hide")} disabled={busy !== null} className={buttonSecondary}>
            <EyeOff size={20} aria-hidden="true" />
            Ẩn mẫu
          </button>
        ) : null}
        {actions.includes("SHOW") ? (
          <button type="button" onClick={() => void act("show")} disabled={busy !== null} className={buttonSecondary}>
            <Eye size={20} aria-hidden="true" />
            Hiện lại
          </button>
        ) : null}
        <button type="button" onClick={() => void save()} disabled={busy !== null} className={design ? buttonSecondary : buttonPrimary}>
          {busy === "save" ? "Đang lưu…" : design ? "Lưu" : "Lưu và tiếp tục"}
        </button>
        {actions.includes("SUBMIT") ? (
          <button type="button" onClick={() => void act("submit")} disabled={busy !== null} className={buttonPrimary}>
            <Send size={20} aria-hidden="true" />
            {busy === "submit" ? "Đang gửi…" : "Gửi duyệt"}
          </button>
        ) : null}
      </div>

      {confirmDelete && design ? (
        <Dialog title="Xoá mẫu nhà?" onClose={() => setConfirmDelete(false)}>
          <p>Mẫu &quot;{design.title}&quot; sẽ bị xoá khỏi danh sách của bạn và khỏi trang công khai.</p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDelete(false)} className={buttonSecondary}>
              Huỷ
            </button>
            <button type="button" onClick={() => void remove()} disabled={busy === "delete"} className={buttonDanger}>
              {busy === "delete" ? "Đang xoá…" : "Xoá mẫu"}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

function NumberField({
  label,
  name,
  required,
  decimal,
  error,
  values,
  set,
  errors,
  field,
}: {
  label: string;
  name: keyof DesignFormValues;
  required?: boolean;
  decimal?: boolean;
  error?: string;
  values: DesignFormValues;
  set: (key: keyof DesignFormValues) => (event: React.ChangeEvent<HTMLInputElement>) => void;
  errors: Record<string, string>;
  field: (name: string) => string;
}) {
  const message = error ?? errors[name];
  return (
    <Field label={label} htmlFor={field(name)} error={message} required={required}>
      <input
        id={field(name)}
        inputMode={decimal ? "decimal" : "numeric"}
        value={values[name]}
        onChange={set(name)}
        className={inputClass}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? `${field(name)}-error` : undefined}
      />
    </Field>
  );
}
