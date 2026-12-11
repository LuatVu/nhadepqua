"use client";

import { useId, useState } from "react";
import { Field, inputClass } from "@/components/form";
import { bff } from "@/lib/api/bff";
import { ROLE_LABELS } from "./messages";
import { ReasonAction } from "./reason-action";

type Role = "ADMIN" | "MODERATOR" | "DESIGNER";
const ROLES: Role[] = ["ADMIN", "MODERATOR", "DESIGNER"];

/** Lock or unlock (ADMIN, MODERATOR); the API refuses staff accounts and oneself. */
export function LockAction({ userId, locked }: { userId: string; locked: boolean }) {
  const path = { params: { path: { id: userId } } };
  return locked ? (
    <ReasonAction
      label="Mở khoá tài khoản"
      title="Mở khoá tài khoản"
      description="Tài khoản đăng nhập lại được; tin và mẫu nhà còn hạn hiển thị trở lại."
      confirmLabel="Mở khoá"
      run={(reason) => bff.POST("/api/v1/admin/users/{id}/unlock", { ...path, body: { reason } })}
    />
  ) : (
    <ReasonAction
      label="Khoá tài khoản"
      title="Khoá tài khoản"
      danger
      description="Đăng xuất mọi thiết bị, ẩn toàn bộ tin và mẫu nhà khỏi trang công khai. Tiền trong ví và hạn tin giữ nguyên."
      confirmLabel="Khoá"
      run={(reason) => bff.POST("/api/v1/admin/users/{id}/lock", { ...path, body: { reason } })}
    />
  );
}

/** Credit or debit a balance through the ledger (A2, ADMIN). One key per opening. */
export function WalletAdjustAction({ userId }: { userId: string }) {
  const id = useId();
  const [key, setKey] = useState("");
  const [balanceType, setBalanceType] = useState<"MAIN" | "PROMO">("MAIN");
  const [direction, setDirection] = useState<"CREDIT" | "DEBIT">("CREDIT");
  const [amount, setAmount] = useState("");
  const [expires, setExpires] = useState("");
  const needsExpiry = balanceType === "PROMO" && direction === "CREDIT";

  return (
    <ReasonAction
      label="Điều chỉnh số dư"
      title="Điều chỉnh số dư ví"
      secondary
      description="Ghi một dòng vào sổ cái, người dùng thấy trong lịch sử ví kèm lý do. Không trừ quá số dư hiện có."
      confirmLabel="Ghi điều chỉnh"
      onOpen={() => setKey(crypto.randomUUID())}
      run={(reason) =>
        bff.POST("/api/v1/admin/users/{id}/wallet-adjustments", {
          params: { path: { id: userId }, header: { "Idempotency-Key": key } },
          body: {
            balanceType,
            direction,
            amount: Number(amount.replace(/\D/g, "")),
            reason,
            ...(needsExpiry && expires ? { promoExpiresAt: new Date(`${expires}T23:59:59+07:00`).toISOString() } : {}),
          },
        })
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Số dư" htmlFor={`${id}-type`}>
          <select id={`${id}-type`} value={balanceType} onChange={(e) => setBalanceType(e.target.value as "MAIN" | "PROMO")} className={inputClass}>
            <option value="MAIN">Ví chính</option>
            <option value="PROMO">Ví khuyến mãi</option>
          </select>
        </Field>
        <Field label="Loại" htmlFor={`${id}-dir`}>
          <select id={`${id}-dir`} value={direction} onChange={(e) => setDirection(e.target.value as "CREDIT" | "DEBIT")} className={inputClass}>
            <option value="CREDIT">Cộng tiền</option>
            <option value="DEBIT">Trừ tiền</option>
          </select>
        </Field>
        <Field label="Số tiền (đồng)" htmlFor={`${id}-amount`} required>
          <input id={`${id}-amount`} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Field>
        {needsExpiry ? (
          <Field label="Hết hạn khuyến mãi" htmlFor={`${id}-exp`} required>
            <input id={`${id}-exp`} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={inputClass} />
          </Field>
        ) : null}
      </div>
    </ReasonAction>
  );
}

export function UnfreezeAction({ userId }: { userId: string }) {
  return (
    <ReasonAction
      label="Mở băng ví"
      title="Mở băng ví"
      secondary
      description="Ví bị đóng băng do hoàn tiền từ cửa hàng ứng dụng. Chỉ mở khi đã xử lý xong khoản thiếu."
      confirmLabel="Mở băng"
      run={(reason) => bff.POST("/api/v1/admin/users/{id}/wallet/unfreeze", { params: { path: { id: userId } }, body: { reason } })}
    />
  );
}

/** Grant a role (ADMIN only). The API refuses locked accounts. */
export function GrantRoleAction({ userId, roles }: { userId: string; roles: Role[] }) {
  const id = useId();
  const free = ROLES.filter((r) => !roles.includes(r));
  const [role, setRole] = useState<Role>(free[0] ?? "MODERATOR");
  if (free.length === 0) return null;
  return (
    <ReasonAction
      label="Cấp quyền"
      title="Cấp quyền"
      secondary
      confirmLabel="Cấp quyền"
      onOpen={() => setRole(free[0]!)}
      run={(reason) => bff.POST("/api/v1/admin/users/{id}/roles", { params: { path: { id: userId } }, body: { role, reason } })}
    >
      <Field label="Vai trò" htmlFor={`${id}-role`}>
        <select id={`${id}-role`} value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputClass}>
          {free.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABELS[r]}
            </option>
          ))}
        </select>
      </Field>
    </ReasonAction>
  );
}

export function RevokeRoleAction({ userId, role }: { userId: string; role: Role }) {
  return (
    <ReasonAction
      label={`Thu hồi ${ROLE_LABELS[role]?.toLowerCase()}`}
      title={`Thu hồi quyền ${ROLE_LABELS[role]?.toLowerCase()}`}
      danger
      secondary
      description="Có hiệu lực ngay ở lần gọi API tiếp theo. Không thu hồi được quyền quản trị của chính mình hoặc của quản trị viên cuối cùng."
      confirmLabel="Thu hồi"
      run={(reason) =>
        bff.POST("/api/v1/admin/users/{id}/roles/{role}/revoke", { params: { path: { id: userId, role } }, body: { reason } })
      }
    />
  );
}
