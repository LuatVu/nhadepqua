/** Vietnamese query values of the status tabs on /quan-ly-tin. */
export const STATUS_TABS = [
  { slug: "", status: undefined, label: "Tất cả" },
  { slug: "dang-hien-thi", status: "PUBLISHED", label: "Đang hiển thị" },
  { slug: "nhap", status: "DRAFT", label: "Tin nháp" },
  { slug: "da-an", status: "HIDDEN", label: "Đã ẩn" },
  { slug: "het-han", status: "EXPIRED", label: "Hết hạn" },
] as const;

export type PostStatus = "DRAFT" | "PUBLISHED" | "HIDDEN" | "EXPIRED";

export function tabFor(slug: string | string[] | undefined) {
  const value = Array.isArray(slug) ? slug[0] : slug;
  return STATUS_TABS.find((tab) => tab.slug === value) ?? STATUS_TABS[0];
}
