import { formatVnd } from "@/lib/format/money";

const NUMBER = new Intl.NumberFormat("vi-VN");

/** Change against the previous range, e.g. "+12% so với kỳ trước". */
export function change(value: number, previous: number | null): string | null {
  if (previous === null) return null;
  if (previous === 0) return value === 0 ? "Không đổi so với kỳ trước" : "Kỳ trước: 0";
  const percent = Math.round(((value - previous) / previous) * 100);
  return `${percent > 0 ? "+" : ""}${percent}% so với kỳ trước`;
}

export function MetricCard({
  label,
  value,
  previous,
  money = false,
}: {
  label: string;
  value: number;
  previous: number | null;
  money?: boolean;
}) {
  const delta = change(value, previous);
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-surface p-4">
      <p className="text-sm text-text-secondary">{label}</p>
      <p className="text-h4 font-bold">{money ? formatVnd(value) : NUMBER.format(value)}</p>
      {delta ? <p className="text-caption text-text-muted">{delta}</p> : null}
    </div>
  );
}

/** A labelled horizontal bar list (no chart library): share of the largest value. */
export function Bars({ rows, money = false }: { rows: { label: string; value: number }[]; money?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="text-sm text-text-secondary">Chưa có dữ liệu.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((row) => (
        <li key={row.label} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span className="truncate text-text-secondary">{row.label}</span>
          <span className="h-2 rounded-full bg-surface-muted">
            <span className="block h-2 rounded-full bg-action" style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <span className="tabular-nums">{money ? formatVnd(row.value) : NUMBER.format(row.value)}</span>
        </li>
      ))}
    </ul>
  );
}
