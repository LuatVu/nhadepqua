import Link from "next/link";

/** Signed-in page of a role the account does not have (designer, admin). */
export function Forbidden({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-border bg-surface p-8 text-center">
      <p className="font-medium">Bạn chưa có quyền vào trang này.</p>
      <p className="mt-1 text-text-secondary">{text}</p>
      <Link href="/" className="mt-3 inline-block text-action-hover underline">
        Về trang chủ
      </Link>
    </div>
  );
}
