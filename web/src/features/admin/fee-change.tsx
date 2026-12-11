"use client";

import { useId, useState } from "react";
import { Field, inputClass } from "@/components/form";
import { bff } from "@/lib/api/bff";
import type { Schemas } from "@/lib/api/client";
import { ReasonAction } from "./reason-action";

type Fee = Schemas["AdminFeeDto"];
const digits = (value: string) => Number(value.replace(/\D/g, ""));

/**
 * Replace one fee from now on (D1, D8): the old row is closed, a new one starts; posts
 * already paid keep what they paid. Amounts are whole thousands of đồng.
 */
export function FeeChange({ fee }: { fee: Fee }) {
  const id = useId();
  const weighted = fee.amount === null;
  const [amount, setAmount] = useState(String(fee.amount ?? ""));
  const [percent, setPercent] = useState(String(fee.pricePercent ?? ""));
  const [days, setDays] = useState(String(fee.durationDays ?? ""));

  return (
    <ReasonAction
      label="Đổi"
      title={`Đổi phí: ${fee.action.label}${fee.vipLevel ? ` · ${fee.vipLevel.label}` : ""}`}
      secondary
      description="Giá mới áp dụng từ lúc lưu cho mọi thao tác sau đó, kể cả lần gia hạn tự động kế tiếp."
      confirmLabel="Lưu giá mới"
      onOpen={() => {
        setAmount(String(fee.amount ?? ""));
        setPercent(String(fee.pricePercent ?? ""));
        setDays(String(fee.durationDays ?? ""));
      }}
      run={(reason) =>
        bff.POST("/api/v1/admin/fees", {
          body: {
            action: fee.action.code as Schemas["FeeChangeBody"]["action"],
            vipLevel: fee.vipLevel?.code ?? null,
            ...(weighted
              ? { baseAction: fee.baseAction?.code as Schemas["FeeChangeBody"]["baseAction"], pricePercent: Number(percent) }
              : { amount: digits(amount) }),
            ...(fee.durationDays !== null ? { durationDays: digits(days) } : {}),
            reason,
          },
        })
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {weighted ? (
          <Field label={`Phần trăm của ${fee.baseAction?.label ?? "phí gốc"}`} htmlFor={`${id}-pct`} required>
            <input id={`${id}-pct`} inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} className={inputClass} />
          </Field>
        ) : (
          <Field label="Số tiền (đồng)" htmlFor={`${id}-amount`} required hint="Bội số của 1.000đ">
            <input id={`${id}-amount`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
          </Field>
        )}
        {fee.durationDays !== null ? (
          <Field label="Số ngày hiển thị" htmlFor={`${id}-days`} required>
            <input id={`${id}-days`} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className={inputClass} />
          </Field>
        ) : null}
      </div>
    </ReasonAction>
  );
}
