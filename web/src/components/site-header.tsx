import Image from "next/image";
import { PencilLine } from "lucide-react";
import Link from "next/link";
import { UserMenu } from "@/features/auth/user-menu";
import { DesktopNav, MobileNav } from "./site-nav";

export function SiteHeader() {
  return (
    // Sticky under lg so the menu button stays in reach; the opened menu sits right below (top-16).
    <header className="sticky top-0 z-30 border-b border-border bg-surface lg:static">
      <div className="mx-auto flex h-16 max-w-page items-center gap-2 px-2 sm:gap-4 sm:px-6">
        <MobileNav />
        <Link href="/" aria-label="Nhà Đẹp Quá, trang chủ" className="shrink-0">
          <Image
            src="/brand/nhadepqua_logo.svg"
            alt="Nhà Đẹp Quá"
            width={160}
            height={38}
            priority
            unoptimized
            className="h-auto w-26 sm:w-40"
          />
        </Link>
        <DesktopNav />
        <div className="ml-auto flex items-center gap-2">
          <UserMenu />
          <Link
            href="/dang-tin"
            aria-label="Đăng tin"
            className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-action px-3 font-medium text-surface hover:bg-action-hover sm:px-4"
          >
            <PencilLine size={20} aria-hidden="true" />
            <span className="hidden sm:inline">Đăng tin</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
