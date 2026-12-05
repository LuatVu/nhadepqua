import Image from "next/image";
import Link from "next/link";

// Skeleton home page: layout and tokens only. Real sections (search, featured
// listings, projects, house designs) are built per use case (UC-SEARCH-01).
export default function HomePage() {
  return (
    <>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex min-h-16 max-w-[1240px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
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
          <nav aria-label="Điều hướng chính" className="flex flex-wrap gap-2 font-medium">
            <Link href="/mua-ban-nha-dat" className="rounded-sm px-3 py-2 text-text-secondary hover:bg-action-soft hover:text-action-hover">
              Mua bán
            </Link>
            <Link href="/cho-thue-nha-dat" className="rounded-sm px-3 py-2 text-text-secondary hover:bg-action-soft hover:text-action-hover">
              Cho thuê
            </Link>
            <Link href="/du-an" className="rounded-sm px-3 py-2 text-text-secondary hover:bg-action-soft hover:text-action-hover">
              Dự án
            </Link>
            <Link href="/mau-nha" className="rounded-sm px-3 py-2 text-text-secondary hover:bg-action-soft hover:text-action-hover">
              Mẫu nhà
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-brand text-surface">
          <div className="mx-auto max-w-[1240px] px-4 py-16 sm:px-6">
            <h1 className="max-w-3xl text-[32px] font-bold leading-tight sm:text-[46px]">
              Mua bán, cho thuê nhà đất trên toàn quốc
            </h1>
            <p className="mt-3 max-w-2xl text-lg text-primary-50">
              Trang đang được xây dựng.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
