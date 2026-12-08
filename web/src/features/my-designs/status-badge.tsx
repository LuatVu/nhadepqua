/** Status of a design as the API names it; the colour only follows the code. */
const STYLE: Record<string, string> = {
  DRAFT: "bg-surface-muted text-text-secondary",
  PENDING_REVIEW: "bg-highlight-soft text-vip-gold-text",
  APPROVED: "bg-action-soft text-action-hover",
  REJECTED: "bg-danger-soft text-danger",
  HIDDEN: "bg-surface-muted text-text-secondary",
};

export function DesignStatusBadge({ status, label }: { status: string; label: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-caption font-bold ${STYLE[status] ?? STYLE.DRAFT}`}>{label}</span>;
}
