import Link from "next/link";

const TABS = [
  { href: "/tin-da-luu", label: "Tin đăng" },
  { href: "/tin-da-luu/mau-nha", label: "Mẫu nhà" },
] as const;

/** Saved posts and saved designs share one place in the account menu. */
export function SavedTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Mục đã lưu" className="mt-4 flex gap-2">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm ${
            tab.href === current ? "border-action bg-action-soft font-medium text-action-hover" : "border-border bg-surface hover:border-action"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
