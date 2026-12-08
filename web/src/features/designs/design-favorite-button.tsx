"use client";

import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { bff } from "@/lib/api/bff";
import { useSignedInUser } from "../auth/use-signed-in-user";

/*
 * Saved designs of the signed-in user (UC-DESIGN-09). The IDs load once per page view and
 * are shared by every button on the page, so cached public pages stay cacheable.
 */
let saved: { user: string; ids: Set<number> } | null = null;
let loading: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function load(user: string) {
  if (saved?.user === user || loading === user) return;
  loading = user;
  bff
    .GET("/api/v1/me/design-favorites/ids")
    .then((result) => {
      if (result.data) saved = { user, ids: new Set(result.data.data) };
    })
    .catch(() => undefined)
    .finally(() => {
      loading = null;
      emit();
    });
}

function useSavedIds(user: string | null): Set<number> | null {
  useEffect(() => {
    if (user) load(user);
  }, [user]);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (user && saved?.user === user ? saved.ids : null),
    () => null,
  );
}

export function DesignFavoriteButton({ publicId, variant = "inline" }: { publicId: number; variant?: "inline" | "icon" }) {
  const user = useSignedInUser();
  const router = useRouter();
  const ids = useSavedIds(user);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const isSaved = ids?.has(publicId) ?? false;

  async function toggle() {
    if (!user) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    setBusy(true);
    setError(false);
    const path = { params: { path: { publicId } } };
    const result = isSaved
      ? await bff.DELETE("/api/v1/me/design-favorites/{publicId}", path).catch(() => null)
      : await bff.PUT("/api/v1/me/design-favorites/{publicId}", path).catch(() => null);
    setBusy(false);
    if (result?.response.status === 401) {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (!result?.response.ok) {
      setError(true);
      return;
    }
    const next = new Set(saved?.user === user ? saved.ids : []);
    if (isSaved) next.delete(publicId);
    else next.add(publicId);
    saved = { user, ids: next };
    emit();
  }

  const label = isSaved ? "Bỏ lưu mẫu" : "Lưu mẫu";
  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={(event) => {
          // Inside a card link: save without opening the design.
          event.preventDefault();
          event.stopPropagation();
          void toggle();
        }}
        disabled={busy}
        aria-pressed={isSaved}
        aria-label={label}
        title={error ? "Chưa lưu được, vui lòng thử lại." : label}
        className="inline-flex size-10 items-center justify-center rounded-full bg-surface text-action-hover shadow-card hover:bg-action-soft"
      >
        <Heart size={20} aria-hidden="true" fill={isSaved ? "currentColor" : "none"} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={isSaved}
      className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft disabled:opacity-60"
    >
      <Heart size={20} aria-hidden="true" fill={isSaved ? "currentColor" : "none"} />
      {error ? "Thử lại" : isSaved ? "Đã lưu" : "Lưu mẫu"}
    </button>
  );
}
