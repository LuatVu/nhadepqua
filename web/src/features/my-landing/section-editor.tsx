"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { inputClass } from "@/components/form";
import type { Schemas } from "@/lib/api/client";
import { ImageField, type EditorImage } from "./image-field";

type SectionDto = Schemas["LandingSectionDto"];
type SectionBody = Schemas["LandingSectionBody"];
export type SectionType = SectionBody["type"];
type Background = NonNullable<SectionBody["background"]>;
type AmenityIcon = Schemas["AmenityBody"]["icon"];

export interface SectionDraft {
  key: string;
  type: SectionType;
  background: Background;
  title: string;
  body: string;
  image: EditorImage | null;
  imageRight: boolean;
  images: EditorImage[];
  items: { icon: AmenityIcon; label: string }[];
  columns: string[];
  rows: string[][];
  videoUrl: string;
}

export const SECTION_TYPES: { type: SectionType; label: string }[] = [
  { type: "TEXT", label: "Đoạn văn" },
  { type: "IMAGE", label: "Ảnh lớn" },
  { type: "TEXT_IMAGE", label: "Chữ và ảnh" },
  { type: "GALLERY", label: "Bộ ảnh" },
  { type: "AMENITIES", label: "Tiện ích" },
  { type: "PRICE_TABLE", label: "Bảng giá" },
  { type: "VIDEO", label: "Video YouTube" },
  { type: "MAP", label: "Bản đồ" },
];

const BACKGROUNDS: { code: Background; label: string }[] = [
  { code: "WHITE", label: "Trắng" },
  { code: "SOFT", label: "Xanh nhạt" },
  { code: "BRAND", label: "Xanh đậm" },
];

const AMENITIES: { code: AmenityIcon; label: string }[] = [
  { code: "POOL", label: "Hồ bơi" },
  { code: "PARK", label: "Công viên" },
  { code: "SCHOOL", label: "Trường học" },
  { code: "HOSPITAL", label: "Bệnh viện" },
  { code: "MALL", label: "Mua sắm" },
  { code: "SECURITY", label: "An ninh" },
  { code: "GYM", label: "Thể thao" },
  { code: "PARKING", label: "Bãi đỗ xe" },
  { code: "PLAYGROUND", label: "Khu vui chơi" },
  { code: "TRANSPORT", label: "Giao thông" },
  { code: "RESTAURANT", label: "Ăn uống" },
  { code: "OTHER", label: "Khác" },
];

let counter = 0;
const newKey = () => `s${Date.now()}-${counter++}`;

export function emptySection(type: SectionType): SectionDraft {
  return {
    key: newKey(),
    type,
    background: "WHITE",
    title: "",
    body: "",
    image: null,
    imageRight: true,
    images: [],
    items: type === "AMENITIES" ? [{ icon: "PARK", label: "" }] : [],
    columns: type === "PRICE_TABLE" ? ["Loại căn", "Diện tích", "Giá từ"] : [],
    rows: type === "PRICE_TABLE" ? [["", "", ""]] : [],
    videoUrl: "",
  };
}

const toImage = (image: Schemas["SectionImageDto"]): EditorImage | null =>
  image.uploadId ? { uploadId: image.uploadId, url: image.url, caption: image.caption ?? "" } : null;

export function sectionFromDto(section: SectionDto): SectionDraft {
  return {
    ...emptySection(section.type as SectionType),
    background: section.background as Background,
    title: section.title ?? "",
    body: section.body ?? "",
    image: section.image ? toImage(section.image) : null,
    imageRight: section.imageRight,
    images: section.images.map(toImage).filter((i): i is EditorImage => i !== null),
    items: section.items.map((item) => ({ icon: item.icon as AmenityIcon, label: item.label })),
    columns: section.columns,
    rows: section.rows,
    videoUrl: section.videoId ? `https://youtu.be/${section.videoId}` : "",
  };
}

export function sectionToBody(s: SectionDraft): SectionBody {
  return {
    type: s.type,
    background: s.background,
    title: s.title.trim() || null,
    body: s.body.trim() || null,
    imageUploadId: s.image?.uploadId ?? null,
    imageRight: s.imageRight,
    caption: s.image?.caption.trim() || null,
    images: s.images.map((image) => ({ uploadId: image.uploadId, caption: image.caption.trim() || null })),
    items: s.items.filter((item) => item.label.trim()).map((item) => ({ icon: item.icon, label: item.label.trim() })),
    columns: s.columns,
    rows: s.rows,
    videoUrl: s.videoUrl.trim() || null,
  };
}

/** The list of blocks (L3): add, reorder, remove, and the fields of each type. */
export function SectionsEditor({ sections, onChange }: { sections: SectionDraft[]; onChange: (sections: SectionDraft[]) => void }) {
  const update = (key: string, patch: Partial<SectionDraft>) => onChange(sections.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (index: number, by: number) => {
    const next = [...sections];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    onChange(next);
  };
  const hasMap = sections.some((s) => s.type === "MAP");

  return (
    <div className="flex flex-col gap-4">
      {sections.map((section, index) => (
        <fieldset key={section.key} className="rounded-md border border-border bg-surface p-4">
          <legend className="sr-only">Khối {index + 1}</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">
              {index + 1}. {SECTION_TYPES.find((t) => t.type === section.type)?.label}
            </p>
            <div className="flex items-center gap-1">
              <select
                aria-label="Nền của khối"
                value={section.background}
                onChange={(e) => update(section.key, { background: e.target.value as Background })}
                className={`${inputClass} w-36`}
              >
                {BACKGROUNDS.map((b) => (
                  <option key={b.code} value={b.code}>
                    Nền {b.label.toLowerCase()}
                  </option>
                ))}
              </select>
              <IconButton label="Lên" disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowUp size={18} aria-hidden="true" />
              </IconButton>
              <IconButton label="Xuống" disabled={index === sections.length - 1} onClick={() => move(index, 1)}>
                <ArrowDown size={18} aria-hidden="true" />
              </IconButton>
              <IconButton label="Xoá khối" onClick={() => onChange(sections.filter((s) => s.key !== section.key))}>
                <Trash2 size={18} aria-hidden="true" className="text-danger" />
              </IconButton>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-3">
            <input
              aria-label="Tiêu đề khối"
              placeholder="Tiêu đề khối (không bắt buộc)"
              value={section.title}
              maxLength={150}
              onChange={(e) => update(section.key, { title: e.target.value })}
              className={inputClass}
            />
            <SectionFields section={section} update={(patch) => update(section.key, patch)} />
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        {SECTION_TYPES.filter((t) => t.type !== "MAP" || !hasMap).map((t) => (
          <button
            key={t.type}
            type="button"
            onClick={() => onChange([...sections, emptySection(t.type)])}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-sm border border-action-border bg-surface px-3 text-sm font-medium text-action-hover hover:bg-action-soft"
          >
            <Plus size={16} aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 items-center justify-center rounded-sm hover:bg-action-soft disabled:opacity-40"
    >
      {children}
    </button>
  );
}

const MARKDOWN_HINT = "Hỗ trợ ## tiêu đề, - danh sách, **chữ đậm**, [liên kết](https://...).";

function SectionFields({ section, update }: { section: SectionDraft; update: (patch: Partial<SectionDraft>) => void }) {
  const body = (
    <textarea
      aria-label="Nội dung"
      placeholder={MARKDOWN_HINT}
      rows={5}
      maxLength={5000}
      value={section.body}
      onChange={(e) => update({ body: e.target.value })}
      className={inputClass}
    />
  );
  switch (section.type) {
    case "TEXT":
      return body;
    case "IMAGE":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          <ImageField label="Ảnh" image={section.image} onChange={(image) => update({ image })} />
          {section.image ? (
            <input
              aria-label="Chú thích ảnh"
              placeholder="Chú thích ảnh"
              value={section.image.caption}
              maxLength={200}
              onChange={(e) => update({ image: { ...section.image!, caption: e.target.value } })}
              className={inputClass}
            />
          ) : null}
        </div>
      );
    case "TEXT_IMAGE":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {body}
          <div className="flex flex-col gap-2">
            <ImageField label="Ảnh" image={section.image} onChange={(image) => update({ image })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={section.imageRight} onChange={(e) => update({ imageRight: e.target.checked })} className="size-4" />
              Ảnh bên phải
            </label>
          </div>
        </div>
      );
    case "GALLERY":
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {section.images.map((image, i) => (
            <ImageField
              key={image.uploadId}
              label={`Ảnh ${i + 1}`}
              aspect="aspect-[4/3]"
              image={image}
              onChange={(next) =>
                update({ images: next ? section.images.map((img, j) => (j === i ? next : img)) : section.images.filter((_, j) => j !== i) })
              }
            />
          ))}
          {section.images.length < 12 ? (
            <ImageField
              key={`new-${section.images.length}`}
              label="Thêm ảnh (2–12 ảnh)"
              aspect="aspect-[4/3]"
              image={null}
              onChange={(next) => (next ? update({ images: [...section.images, next] }) : undefined)}
            />
          ) : null}
        </div>
      );
    case "AMENITIES":
      return (
        <div className="flex flex-col gap-2">
          {section.items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <select
                aria-label="Biểu tượng"
                value={item.icon}
                onChange={(e) => update({ items: section.items.map((it, j) => (j === i ? { ...it, icon: e.target.value as AmenityIcon } : it)) })}
                className={`${inputClass} w-40`}
              >
                {AMENITIES.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.label}
                  </option>
                ))}
              </select>
              <input
                aria-label="Tên tiện ích"
                placeholder="Ví dụ: Hồ bơi tràn bờ"
                value={item.label}
                maxLength={80}
                onChange={(e) => update({ items: section.items.map((it, j) => (j === i ? { ...it, label: e.target.value } : it)) })}
                className={inputClass}
              />
              <IconButton label="Xoá tiện ích" onClick={() => update({ items: section.items.filter((_, j) => j !== i) })}>
                <Trash2 size={18} aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          {section.items.length < 24 ? (
            <button
              type="button"
              onClick={() => update({ items: [...section.items, { icon: "OTHER", label: "" }] })}
              className="self-start text-sm font-medium text-action-hover hover:underline"
            >
              + Thêm tiện ích
            </button>
          ) : null}
        </div>
      );
    case "PRICE_TABLE":
      return <PriceTableFields section={section} update={update} />;
    case "VIDEO":
      return (
        <>
          <input
            aria-label="Link YouTube"
            placeholder="https://www.youtube.com/watch?v=..."
            value={section.videoUrl}
            maxLength={300}
            onChange={(e) => update({ videoUrl: e.target.value })}
            className={inputClass}
          />
          {body}
        </>
      );
    case "MAP":
      return (
        <>
          <p className="text-sm text-text-secondary">Bản đồ hiện ở vị trí này, theo vị trí đã chọn trong phần thông tin chung.</p>
          {body}
        </>
      );
    default:
      return null;
  }
}

function PriceTableFields({ section, update }: { section: SectionDraft; update: (patch: Partial<SectionDraft>) => void }) {
  const setCell = (r: number, c: number, value: string) =>
    update({ rows: section.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? value : cell)) : row)) });
  return (
    <div className="flex flex-col gap-2 overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            {section.columns.map((column, c) => (
              <th key={c} className="p-1">
                <input
                  aria-label={`Tên cột ${c + 1}`}
                  value={column}
                  maxLength={60}
                  onChange={(e) => update({ columns: section.columns.map((col, j) => (j === c ? e.target.value : col)) })}
                  className={`${inputClass} font-medium`}
                />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className="p-1">
                  <input aria-label={`Dòng ${r + 1}, cột ${c + 1}`} value={cell} maxLength={200} onChange={(e) => setCell(r, c, e.target.value)} className={inputClass} />
                </td>
              ))}
              <td>
                <IconButton label="Xoá dòng" onClick={() => update({ rows: section.rows.filter((_, i) => i !== r) })}>
                  <Trash2 size={18} aria-hidden="true" />
                </IconButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-4 text-sm font-medium text-action-hover">
        {section.rows.length < 30 ? (
          <button type="button" onClick={() => update({ rows: [...section.rows, section.columns.map(() => "")] })} className="hover:underline">
            + Thêm dòng
          </button>
        ) : null}
        {section.columns.length < 6 ? (
          <button
            type="button"
            onClick={() => update({ columns: [...section.columns, ""], rows: section.rows.map((row) => [...row, ""]) })}
            className="hover:underline"
          >
            + Thêm cột
          </button>
        ) : null}
        {section.columns.length > 1 ? (
          <button
            type="button"
            onClick={() => update({ columns: section.columns.slice(0, -1), rows: section.rows.map((row) => row.slice(0, -1)) })}
            className="hover:underline"
          >
            Bớt cột cuối
          </button>
        ) : null}
      </div>
    </div>
  );
}
