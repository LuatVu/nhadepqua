import type { ReactNode } from "react";

/** Shared form styles (ui.md "Ô nhập, chọn"): 44 px high, input border, 8 px radius. */
export const inputClass =
  "min-h-11 w-full rounded-sm border border-border-input bg-surface px-3 text-base aria-[invalid=true]:border-danger disabled:bg-surface-muted";

export const buttonPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-action px-5 font-medium text-surface hover:bg-action-hover disabled:opacity-60";
export const buttonSecondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border border-action-border bg-surface px-5 font-medium text-action-hover hover:bg-action-soft disabled:opacity-60";
export const buttonDanger =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-danger px-5 font-medium text-surface hover:opacity-90 disabled:opacity-60";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-text-secondary">
        {label}
        {required ? <span className="text-danger"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-text-secondary">{hint}</p>
      ) : null}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  const tones = {
    info: "border-action-border bg-action-soft",
    error: "border-danger bg-danger-soft",
    success: "border-action-border bg-action-soft",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-sm border p-3 text-sm text-text ${tones[tone]}`}>
      {children}
    </div>
  );
}
