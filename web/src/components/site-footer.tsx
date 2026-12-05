import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t border-border bg-surface">
      <div className="mx-auto grid max-w-page gap-6 px-4 py-10 text-sm text-text-secondary sm:grid-cols-3 sm:px-6">
        <div>
          <Image src="/brand/nhadepqua_logo.svg" alt="Nhà Đẹp Quá" width={140} height={33} unoptimized />
          <p className="mt-3">Mua bán, cho thuê nhà đất, dự án và mẫu thiết kế nhà trên toàn quốc.</p>
        </div>
        <nav aria-label="Liên kết cuối trang" className="flex flex-col gap-2">
          <Link href="/mua-ban-nha-dat" className="hover:text-action-hover">Nhà đất bán</Link>
          <Link href="/cho-thue-nha-dat" className="hover:text-action-hover">Nhà đất cho thuê</Link>
          <Link href="/mua-ban-can-ho-chung-cu" className="hover:text-action-hover">Căn hộ chung cư</Link>
        </nav>
        <p>© Nhà Đẹp Quá</p>
      </div>
    </footer>
  );
}
