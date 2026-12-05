import Link from "next/link";

export function StatusMessage({ title, text }: { title: string; text: string }) {
  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 py-20 text-center sm:px-6">
      <h1 className="text-h1-sm font-bold sm:text-h1">{title}</h1>
      <p className="mt-3 text-text-secondary">{text}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className="inline-flex h-12 items-center rounded-sm bg-action px-6 font-medium text-surface hover:bg-action-hover">
          Về trang chủ
        </Link>
        <Link href="/mua-ban-nha-dat" className="inline-flex h-12 items-center rounded-sm border border-action-border bg-surface px-6 font-medium text-action-hover">
          Xem nhà đất bán
        </Link>
      </div>
    </main>
  );
}
