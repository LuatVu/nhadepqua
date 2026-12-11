"use client";

import { ChevronDown, CircleUserRound, DraftingCompass, Heart, LayoutList, LogOut, Package, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { bff } from "@/lib/api/bff";
import { isStaff } from "@/lib/auth/staff";
import { signOut } from "./sign-out";
import { useSignedInUser } from "./use-signed-in-user";

const ITEMS = [
  { href: "/quan-ly-tin", label: "Quản lý tin", icon: LayoutList },
  { href: "/vi-tien", label: "Ví tiền", icon: Wallet },
  { href: "/goi-dang-tin", label: "Gói đăng tin", icon: Package },
  { href: "/tin-da-luu", label: "Đã lưu", icon: Heart },
  { href: "/tai-khoan", label: "Tài khoản", icon: CircleUserRound },
];

/** Shown by role; the API decides the roles and checks them again on every call. */
const ROLE_ITEMS = [
  { role: "DESIGNER", href: "/thiet-ke", label: "Mẫu nhà của tôi", icon: DraftingCompass },
  { role: "STAFF", href: "/admin", label: "Quản trị", icon: ShieldCheck },
] as const;

/** Header account area: "Đăng nhập" when signed out, a menu with the user's name otherwise. */
export function UserMenu() {
  const name = useSignedInUser();
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  // Roles load when the menu first opens, so cached public pages make no extra request.
  const [roles, setRoles] = useState<{ user: string; roles: string[] } | null>(null);
  const loadRoles = () => {
    if (!name || roles?.user === name) return;
    void bff
      .GET("/api/v1/me")
      .then((result) => setRoles({ user: name, roles: result.data?.data.roles ?? [] }))
      .catch(() => undefined);
  };
  const items = [
    ...ITEMS,
    ...ROLE_ITEMS.filter(
      (item) => roles?.user === name && (item.role === "STAFF" ? isStaff(roles.roles) : roles.roles.includes(item.role)),
    ),
  ];
  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  if (!name) {
    return (
      <Link
        href="/dang-nhap"
        // Come back to this page after signing in (read at click time: no URL hook in the shared header).
        onClick={(event) => {
          const here = window.location.pathname + window.location.search;
          if (here !== "/" && !here.startsWith("/dang-nhap")) {
            event.preventDefault();
            router.push(`/dang-nhap?next=${encodeURIComponent(here)}`);
          }
        }}
        className="inline-flex min-h-11 items-center rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft"
      >
        Đăng nhập
      </Link>
    );
  }

  return (
    <details ref={menu} className="group relative" onToggle={loadRoles}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sm px-3 font-medium hover:bg-action-soft [&::-webkit-details-marker]:hidden">
        <CircleUserRound size={22} aria-hidden="true" />
        <span className="max-w-36 truncate">{name}</span>
        <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-56 rounded-md border border-border bg-surface py-2 shadow-pop">
        <ul>
          {items.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} onClick={close} className="flex min-h-11 items-center gap-3 px-4 hover:bg-action-soft hover:text-action-hover">
                <Icon size={20} aria-hidden="true" />
                {label}
              </Link>
            </li>
          ))}
          <li className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={() => {
                close();
                void signOut();
              }}
              className="flex min-h-11 w-full items-center gap-3 px-4 text-left hover:bg-action-soft hover:text-action-hover"
            >
              <LogOut size={20} aria-hidden="true" />
              Đăng xuất
            </button>
          </li>
        </ul>
      </div>
    </details>
  );
}
