"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { Field, inputClass } from "@/components/form";
import { bff } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { formatVnd } from "@/lib/format/money";
import { ReasonAction } from "./reason-action";

type Package = Schemas["AdminPackageDto"];
type CodeLabel = Schemas["CodeLabelDto"];
interface Term {
  months: string;
  isSubscription: boolean;
  pricePercent: string;
  isActive: boolean;
}

const digits = (value: string) => Number(value.replace(/\D/g, ""));
const initialTerms = (pkg?: Package): Term[] =>
  pkg?.prices.map((p) => ({ months: String(p.months), isSubscription: p.isSubscription, pricePercent: String(p.pricePercent), isActive: p.isActive })) ?? [
    { months: "1", isSubscription: false, pricePercent: "100", isActive: true },
  ];

/**
 * Create or edit a package (UC-ADMIN-05, D6): quotas per VIP level, terms as a percent of
 * the monthly price. Amounts are computed by the API (preview and on save).
 */
export function PackageEditor({ pkg, vipLevels }: { pkg?: Package; vipLevels: CodeLabel[] }) {
  const id = useId();
  const [code, setCode] = useState("");
  const [name, setName] = useState(pkg?.name ?? "");
  const [description, setDescription] = useState(pkg?.description ?? "");
  const [monthly, setMonthly] = useState(String(pkg?.monthlyPrice ?? ""));
  const [isActive, setIsActive] = useState(pkg?.isActive ?? false);
  const [sortOrder, setSortOrder] = useState(String(pkg?.sortOrder ?? 10));
  const [quotas, setQuotas] = useState<Record<string, string>>(() =>
    Object.fromEntries(vipLevels.map((v) => [v.code, String(pkg?.quotas.find((q) => q.vipLevel.code === v.code)?.quantity ?? 0)])),
  );
  const [terms, setTerms] = useState<Term[]>(() => initialTerms(pkg));
  const [preview, setPreview] = useState<Record<number, number>>({});
  const free = pkg?.isFree ?? false;

  function reset() {
    setCode("");
    setName(pkg?.name ?? "");
    setDescription(pkg?.description ?? "");
    setMonthly(String(pkg?.monthlyPrice ?? ""));
    setIsActive(pkg?.isActive ?? false);
    setSortOrder(String(pkg?.sortOrder ?? 10));
    setTerms(initialTerms(pkg));
    setPreview({});
  }

  async function refreshPreview(next: Term[] = terms) {
    const body = { monthlyPrice: digits(monthly), prices: next.map((t) => ({ months: digits(t.months), pricePercent: Number(t.pricePercent) })) };
    const result = await bff.POST("/api/v1/admin/packages/price-preview", { body }).catch(() => null);
    if (result?.data) setPreview(Object.fromEntries(result.data.data.map((p, i) => [i, p.amount])));
  }

  const update = (index: number, patch: Partial<Term>) => setTerms((all) => all.map((t, i) => (i === index ? { ...t, ...patch } : t)));

  const body = {
    name: name.trim(),
    description: description.trim() || null,
    monthlyPrice: digits(monthly),
    isActive,
    sortOrder: digits(sortOrder),
    quotas: Object.entries(quotas).map(([vipLevel, quantity]) => ({ vipLevel, quantity: digits(quantity) })),
    prices: terms.map((t) => ({ months: digits(t.months), isSubscription: t.isSubscription, pricePercent: Number(t.pricePercent), isActive: t.isActive })),
  };

  return (
    <ReasonAction
      label={pkg ? "Sửa" : "Tạo gói"}
      title={pkg ? `Sửa gói ${pkg.name}` : "Tạo gói mới"}
      secondary={Boolean(pkg)}
      description={
        pkg?.activeSubscriptions
          ? `${pkg.activeSubscriptions} thuê bao đang tự gia hạn sẽ trả giá mới từ lần gia hạn kế tiếp.`
          : "Giá các kỳ hạn = giá tháng × số tháng × phần trăm, làm tròn theo quy tắc của hệ thống."
      }
      confirmLabel="Lưu gói"
      onOpen={reset}
      run={(reason) =>
        pkg
          ? bff.PUT("/api/v1/admin/packages/{id}", { params: { path: { id: pkg.id } }, body: { ...body, reason } })
          : bff.POST("/api/v1/admin/packages", { body: { ...body, code: code.trim().toUpperCase(), reason } })
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {!pkg ? (
          <Field label="Mã gói" htmlFor={`${id}-code`} required hint="Chữ in hoa, số, gạch dưới; không đổi được">
            <input id={`${id}-code`} value={code} onChange={(e) => setCode(e.target.value)} className={inputClass} />
          </Field>
        ) : null}
        <Field label="Tên gói" htmlFor={`${id}-name`} required>
          <input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Giá một tháng (đồng)" htmlFor={`${id}-monthly`} required>
          <input
            id={`${id}-monthly`}
            inputMode="numeric"
            disabled={free}
            value={monthly}
            onChange={(e) => setMonthly(e.target.value)}
            onBlur={() => void refreshPreview()}
            className={inputClass}
          />
        </Field>
        <Field label="Thứ tự" htmlFor={`${id}-order`}>
          <input id={`${id}-order`} inputMode="numeric" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Mô tả" htmlFor={`${id}-desc`} className="sm:col-span-2">
          <textarea id={`${id}-desc`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputClass} py-2`} />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={isActive} disabled={free} onChange={(e) => setIsActive(e.target.checked)} className="size-4" />
          Đang bán (hiện trên trang gói)
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-text-secondary">Lượt tin mỗi tháng</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {vipLevels.map((v) => (
            <label key={v.code} className="flex flex-col gap-1 text-sm">
              {v.label}
              <input
                inputMode="numeric"
                value={quotas[v.code] ?? "0"}
                onChange={(e) => setQuotas((q) => ({ ...q, [v.code]: e.target.value }))}
                className={inputClass}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-text-secondary">Kỳ hạn (thuê bao tự gia hạn luôn 1 tháng)</legend>
        {terms.map((term, i) => (
          <div key={i} className="grid grid-cols-[4rem_5rem_minmax(0,1fr)_auto] items-center gap-2 text-sm">
            <input aria-label="Số tháng" inputMode="numeric" value={term.months} onChange={(e) => update(i, { months: e.target.value })} onBlur={() => void refreshPreview()} className={inputClass} />
            <input aria-label="Phần trăm" inputMode="decimal" value={term.pricePercent} onChange={(e) => update(i, { pricePercent: e.target.value })} onBlur={() => void refreshPreview()} className={inputClass} />
            <span className="flex flex-col">
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={term.isSubscription} onChange={(e) => update(i, { isSubscription: e.target.checked })} />
                Tự gia hạn
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={term.isActive} onChange={(e) => update(i, { isActive: e.target.checked })} />
                Bán
              </label>
              {preview[i] !== undefined ? <span className="tabular-nums text-text-secondary">{formatVnd(preview[i]!)}</span> : null}
            </span>
            <button type="button" aria-label="Bỏ kỳ hạn" onClick={() => setTerms((all) => all.filter((_, j) => j !== i))} className="rounded-sm p-2 hover:bg-surface-muted">
              <Trash2 size={18} aria-hidden="true" />
            </button>
          </div>
        ))}
        <div className="flex gap-3 text-sm">
          <button type="button" onClick={() => setTerms((all) => [...all, { months: "3", isSubscription: false, pricePercent: "100", isActive: true }])} className="inline-flex items-center gap-1 text-action-hover">
            <Plus size={16} aria-hidden="true" /> Thêm kỳ hạn
          </button>
          <button type="button" onClick={() => void refreshPreview()} className="text-action-hover underline">
            Tính giá
          </button>
        </div>
      </fieldset>
    </ReasonAction>
  );
}
