import Image from "next/image";
import { PencilLine } from "lucide-react";
import Link from "next/link";
import { UserMenu } from "@/features/auth/user-menu";

const NAV = [
  { href: "/mua-ban-nha-dat", label: "Mua bán" },
  { href: "/cho-thue-nha-dat", label: "Cho thuê" },
  { href: "/du-an", label: "Dự án" },
  { href: "/mau-nha", label: "Mẫu nhà" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex min-h-16 max-w-page flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6">
        <Link href="/" aria-label="Nhà Đẹp Quá, trang chủ">
          <Image
            src="/brand/nhadepqua_logo.svg"
            alt="Nhà Đẹp Quá"
            width={160}
            height={38}
            priority
            unoptimized
          />
        </Link>
        <nav aria-label="Điều hướng chính" className="flex flex-wrap gap-1 font-medium">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-sm px-3 py-2 text-text-secondary hover:bg-action-soft hover:text-action-hover"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <UserMenu />
          <Link
            href="/dang-tin"
            className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-4 font-medium text-surface hover:bg-action-hover"
          >
            <PencilLine size={20} aria-hidden="true" />
            Đăng tin
          </Link>
        </div>
      </div>
    </header>
  );
}
