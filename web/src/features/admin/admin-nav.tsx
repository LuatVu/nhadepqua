"use client";

import { Armchair, ClipboardCheck, Flag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin/duyet-mau", label: "Duyệt mẫu nhà", icon: ClipboardCheck },
  { href: "/admin/san-pham", label: "Sản phẩm nội thất", icon: Armchair },
  { href: "/admin/bao-cao", label: "Báo cáo vi phạm", icon: Flag },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Quản trị" className="flex gap-1 overflow-x-auto lg:flex-col">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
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
    </nav>
  );
}
