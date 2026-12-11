/** Vietnamese labels of the admin screens (UC-ADMIN-*). Codes come from the API. */

export const NOT_ADMIN_ONLY = "Trang này chỉ dành cho quản trị viên (ADMIN).";

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Quản trị viên",
  MODERATOR: "Kiểm duyệt viên",
  DESIGNER: "Nhà thiết kế",
};

export const USER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Đang hoạt động",
  LOCKED: "Đã khoá",
  DELETED: "Đã xoá",
};

export const PROVIDER_LABELS: Record<string, string> = {
  GOOGLE: "Google",
  FACEBOOK: "Facebook",
  APPLE: "Apple",
  DEV: "Dev",
};

export const POST_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Nháp",
  PUBLISHED: "Đang hiển thị",
  EXPIRED: "Hết hạn",
  HIDDEN: "Đã ẩn",
  DELETED: "Đã xoá",
  PENDING_REVIEW: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Bị từ chối",
  TAKEN_DOWN: "Bị gỡ",
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  USER_LOCK: "Khoá tài khoản",
  USER_UNLOCK: "Mở khoá tài khoản",
  WALLET_ADJUST: "Điều chỉnh số dư",
  WALLET_UNFREEZE: "Mở băng ví",
  ROLE_GRANT: "Cấp quyền",
  ROLE_REVOKE: "Thu hồi quyền",
  FEE_CHANGE: "Đổi biểu phí",
  PACKAGE_CREATE: "Tạo gói",
  PACKAGE_UPDATE: "Sửa gói",
  CATALOG_CREATE: "Thêm danh mục",
  CATALOG_UPDATE: "Sửa danh mục",
  CATALOG_TOGGLE: "Bật/tắt danh mục",
  CATALOG_REORDER: "Sắp xếp danh mục",
  CATALOG_DELETE: "Xoá danh mục",
  HERO_CREATE: "Thêm ảnh nền",
  HERO_UPDATE: "Sửa ảnh nền",
  HERO_REORDER: "Sắp xếp ảnh nền",
  HERO_DELETE: "Xoá ảnh nền",
  SEO_CONTENT_UPSERT: "Lưu nội dung SEO",
  SEO_CONTENT_DELETE: "Xoá nội dung SEO",
  SEO_REDIRECT_SAVE: "Lưu chuyển hướng",
  SEO_REDIRECT_DELETE: "Xoá chuyển hướng",
  DESIGN_APPROVE: "Duyệt mẫu nhà",
  DESIGN_REJECT: "Từ chối mẫu nhà",
  TAKE_DOWN: "Gỡ mẫu nhà",
  LANDING_TAKE_DOWN: "Gỡ landing page",
};

export const CATALOG_KINDS = [
  { kind: "property-types", slug: "loai-bds", label: "Loại nhà đất", hint: "Dùng trong URL danh sách tin, ví dụ /mua-ban-<slug>-ha-noi." },
  { kind: "house-types", slug: "kieu-nha", label: "Kiểu nhà (mẫu nhà)", hint: "Dùng trong URL /mau-<slug>." },
  { kind: "design-styles", slug: "phong-cach", label: "Phong cách thiết kế", hint: "Dùng trong URL /mau-nha-<slug>." },
  { kind: "furniture-categories", slug: "nhom-noi-that", label: "Nhóm nội thất", hint: "Chỉ dùng để phân loại sản phẩm, không có URL riêng." },
] as const;

export const label = (map: Record<string, string>, code: string) => map[code] ?? code;
