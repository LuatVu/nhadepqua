"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Modal on the native <dialog> (focus trap, Esc and the top layer come from the browser).
 * Mount it to open it; `onClose` runs on Esc, the close button or a click on the backdrop.
 */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // No close() in a cleanup: under StrictMode (development) React runs the effect twice on
  // the same element, and the "close" event of that close() would call onClose and unmount
  // the dialog right after it opened. Removing the element on unmount closes it anyway.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-md bg-surface p-0 text-text shadow-lg backdrop:bg-black/40"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        <button type="button" onClick={onClose} aria-label="Đóng" className="-m-2 rounded-sm p-2 hover:bg-surface-muted">
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="px-5 py-4">{children}</div>
    </dialog>
  );
}
