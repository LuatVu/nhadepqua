import Link from "next/link";

/** Numbered pages as plain links (crawlable). hrefFor(1) must return the page without ?trang. */
export function Pagination({
  page,
  totalPages,
  hrefFor,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}) {
  if (totalPages <= 1) return null;
  const from = Math.max(1, page - 2);
  const to = Math.min(totalPages, page + 2);
  const pages = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const base = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm border px-3";
  return (
    <nav aria-label="Phân trang" className="mt-8 flex flex-wrap justify-center gap-2">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={`${base} border-border bg-surface`}>
          Trước
        </Link>
      ) : null}
      {pages.map((p) =>
        p === page ? (
          <span key={p} aria-current="page" className={`${base} border-action bg-action-soft font-medium text-action-hover`}>
            {p}
          </span>
        ) : (
          <Link key={p} href={hrefFor(p)} className={`${base} border-border bg-surface`}>
            {p}
          </Link>
        ),
      )}
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} rel="next" className={`${base} border-border bg-surface`}>
          Sau
        </Link>
      ) : null}
    </nav>
  );
}
