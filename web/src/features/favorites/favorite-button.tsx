"use client";

import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFavorites } from "./favorites-provider";

/** Heart toggle (UC-LISTING-04). Signed out: goes to sign-in and back. */
export function FavoriteButton({
  publicId,
  variant = "overlay",
}: {
  publicId: number;
  variant?: "overlay" | "inline";
}) {
  const { ids, toggle } = useFavorites();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = ids?.has(publicId) ?? false;
  const label = saved ? "Bỏ lưu tin" : "Lưu tin";

  async function onClick() {
    setBusy(true);
    setFailed(false);
    const result = await toggle(publicId);
    setBusy(false);
    if (result === "signin") {
      router.push(`/dang-nhap?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
    if (result === "error") setFailed(true);
  }

  const icon = <Heart size={20} aria-hidden="true" className={saved ? "fill-danger text-danger" : ""} />;
  if (variant === "inline") {
    return (
      <button
        type="button"
        aria-pressed={saved}
        disabled={busy}
        onClick={() => void onClick()}
        className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-border-input bg-surface px-4 font-medium hover:bg-surface-muted"
      >
        {icon}
        {saved ? "Đã lưu" : "Lưu tin"}
        {failed ? <span className="sr-only">Không lưu được, thử lại</span> : null}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={saved}
      title={failed ? "Không lưu được, thử lại" : label}
      disabled={busy}
      onClick={() => void onClick()}
      className="inline-flex size-11 items-center justify-center rounded-full bg-surface/90 shadow-card hover:bg-surface"
    >
      {icon}
    </button>
  );
}
