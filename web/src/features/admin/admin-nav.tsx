"use client";

import {
  Armchair,
  ClipboardCheck,
  Flag,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Receipt,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { bff } from "@/lib/api/bff";

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Administrators only; the rest is open to moderators too (A7). The API checks again. */
  adminOnly?: boolean;
}

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Tổng quan",
    items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Kiểm duyệt",
    items: [
      { href: "/admin/duyet-mau", label: "Duyệt mẫu nhà", icon: ClipboardCheck },
      { href: "/admin/bao-cao", label: "Báo cáo vi phạm", icon: Flag },
      { href: "/admin/nguoi-dung", label: "Người dùng", icon: Users },
    ],
  },
  {
    title: "Nội dung",
    items: [
      { href: "/admin/san-pham", label: "Sản phẩm nội thất", icon: Armchair },
      { href: "/admin/danh-muc", label: "Danh mục", icon: FolderTree },
      { href: "/admin/anh-nen", label: "Ảnh nền trang chủ", icon: ImageIcon },
      { href: "/admin/seo", label: "Nội dung SEO", icon: Search },
    ],
  },
  {
    title: "Kinh doanh",
    items: [
      { href: "/admin/bieu-phi", label: "Biểu phí", icon: Receipt, adminOnly: true },
      { href: "/admin/goi", label: "Gói dịch vụ", icon: Package, adminOnly: true },
    ],
  },
  {
    title: "Hệ thống",
    items: [
      { href: "/admin/nhan-vien", label: "Phân quyền", icon: ShieldCheck, adminOnly: true },
      { href: "/admin/nhat-ky", label: "Nhật ký quản trị", icon: ScrollText, adminOnly: true },
    ],
  },
];

export function AdminNav() {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    let live = true;
    void bff
      .GET("/api/v1/me")
      .then((result) => {
        if (live) setIsAdmin(result.data?.data.roles.includes("ADMIN") ?? false);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  return (
    <nav aria-label="Quản trị" className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-4">
      {GROUPS.map((group) => {
        const items = group.items.filter((item) => isAdmin || !item.adminOnly);
        if (items.length === 0) return null;
        return (
          <div key={group.title} className="flex gap-1 lg:flex-col">
            <p className="hidden px-3 text-caption font-bold uppercase text-text-secondary lg:block">{group.title}</p>
            {items.map(({ href, label, icon: Icon }) => {
              const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 whitespace-nowrap rounded-sm px-3 font-medium ${
                    active ? "bg-action-soft text-action-hover" : "text-text-secondary hover:bg-surface-muted"
                  }`}
                >
                  <Icon size={20} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
