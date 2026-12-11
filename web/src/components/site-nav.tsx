"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { NAV_GROUPS, NAV_ITEMS, type NavItem, isCurrentSection } from "./nav-links";

/*
 * The header is in the root layout, so reading the URL (usePathname) must sit under <Suspense>
 * to keep pages prerenderable: the links render at once, the current-section mark streams in.
 */

/** One row of links in the header, from the lg breakpoint up. */
export function DesktopNav() {
  return (
    <nav aria-label="Điều hướng chính" className="hidden flex-1 gap-0.5 font-medium lg:flex">
      <Suspense fallback={<DesktopLinks pathname={null} />}>
        <CurrentDesktopLinks />
      </Suspense>
    </nav>
  );
}

function CurrentDesktopLinks() {
  return <DesktopLinks pathname={usePathname()} />;
}

function DesktopLinks({ pathname }: { pathname: string | null }) {
  return NAV_ITEMS.map((item) => {
    const current = isCurrent(pathname, item);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={current ? "page" : undefined}
        className={`rounded-sm px-2.5 py-2 hover:bg-action-soft hover:text-action-hover ${
          current ? "bg-action-soft text-action-hover" : "text-text-secondary"
        }`}
      >
        {item.label}
      </Link>
    );
  });
}

/** Menu button under the lg breakpoint; the grouped links open below the header. */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  const close = () => setOpen(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Đóng menu" : "Mở menu"}
        className="flex size-11 items-center justify-center rounded-sm text-text-secondary hover:bg-action-soft"
      >
        {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
      </button>
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Điều hướng chính"
          className="fixed inset-x-0 top-16 bottom-0 z-40 divide-y divide-border overflow-y-auto border-t border-border bg-surface pb-6"
        >
          <Suspense fallback={<MobileGroups pathname={null} onNavigate={close} />}>
            <CurrentMobileGroups onNavigate={close} />
          </Suspense>
        </nav>
      )}
    </div>
  );
}

function CurrentMobileGroups({ onNavigate }: { onNavigate: () => void }) {
  return <MobileGroups pathname={usePathname()} onNavigate={onNavigate} />;
}

function MobileGroups({ pathname, onNavigate }: { pathname: string | null; onNavigate: () => void }) {
  return NAV_GROUPS.map((group) => (
    <div key={group.label} className="py-2">
      <h2 className="px-4 pt-2 pb-1 text-sm font-medium text-text-muted">{group.label}</h2>
      <ul>
        {group.items.map((item) => {
          const current = isCurrent(pathname, item);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                onClick={onNavigate}
                aria-current={current ? "page" : undefined}
                className={`flex min-h-12 items-center px-4 text-base font-medium ${
                  current ? "bg-action-soft text-action-hover" : "text-text"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  ));
}

const isCurrent = (pathname: string | null, item: NavItem) => pathname !== null && isCurrentSection(pathname, item);
