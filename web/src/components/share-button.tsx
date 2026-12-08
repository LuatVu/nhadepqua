"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";

/** Native share sheet where there is one (phones), else copies the link. */
export function ShareButton({ title, path, className = "" }: { title: string; path: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={() => void share()}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-action-border bg-surface px-4 font-medium text-action-hover hover:bg-action-soft ${className}`}
    >
      {copied ? <Check size={20} aria-hidden="true" /> : <Share2 size={20} aria-hidden="true" />}
      <span aria-live="polite">{copied ? "Đã chép link" : "Chia sẻ"}</span>
    </button>
  );
}
