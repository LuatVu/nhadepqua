"use client";

import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Notice, buttonPrimary, buttonSecondary } from "@/components/form";
import { howPaid, vipLevels, vipRank, type HowPaid, type PaidAction, type Pricing } from "@/features/billing/pricing";
import { bff, errorCode, errorMessage } from "@/lib/api/bff";
import { formatVnd } from "@/lib/format/money";

export type PaidKind = "publish" | "renew" | "bump" | "vip";

const TITLES: Record<PaidKind, string> = {
  publish: "Đăng tin",
  renew: "Gia hạn tin",
  bump: "Đẩy tin lên đầu",
  vip: "Đổi cấp VIP",
};

const EXPLAIN: Record<PaidKind, string> = {
  publish: "Tin hiển thị ngay sau khi đăng. Tin VIP đứng trên tin thường trong danh sách.",
  renew: "Cộng thêm số ngày hiển thị vào hạn hiện tại. Tin đã hết hạn sẽ hiển thị lại ngay.",
  bump: "Đưa tin lên đầu danh sách cùng cấp VIP, như tin vừa đăng. Không đổi hạn tin.",
  vip: "Cấp mới áp dụng tới khi tin hết hạn. Nâng cấp trả phí của cấp mới; hạ cấp miễn phí, không hoàn tiền.",
};

const ACTION: Record<PaidKind, PaidAction> = {
  publish: "POST_PUBLISH",
  renew: "POST_RENEW",
  bump: "POST_BUMP",
  vip: "POST_UPGRADE",
};

function PaymentLine({ paid }: { paid: HowPaid }) {
  switch (paid.kind) {
    case "QUOTA":
      return (
        <>
          Dùng 1 lượt của <strong>{paid.packageName}</strong> (còn {paid.remaining})
        </>
      );
    case "WALLET":
      return (
        <>
          Phí <strong className="tabular-nums">{formatVnd(paid.amount)}</strong> trừ từ ví
        </>
      );
    case "FREE":
      return <>Miễn phí</>;
    default:
      return <>Chưa áp dụng cho cấp này</>;
  }
}

/**
 * Confirms a paid action on one post and shows how it will be paid (BR-01). One
 * Idempotency-Key per opening: a double click or a retry after a network error is charged
 * once. Mounted only while open.
 */
export function PaidActionDialog({
  postId,
  kind,
  currentVip,
  pricing,
  onClose,
  onDone,
}: {
  postId: string;
  kind: PaidKind;
  currentVip: string;
  pricing: Pricing;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const levels = vipLevels(pricing.fees);
  const choices = kind === "vip" ? levels.filter((l) => l.code !== currentVip) : levels;
  const [vip, setVip] = useState(() =>
    kind === "vip" ? (choices.find((l) => vipRank(l.code) > vipRank(currentVip)) ?? choices[0])?.code ?? currentVip : currentVip,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; topUp: boolean } | null>(null);

  const downgrade = kind === "vip" && vipRank(vip) < vipRank(currentVip);
  const paid: HowPaid = downgrade ? { kind: "FREE" } : howPaid(pricing, ACTION[kind], vip);
  const short = paid.kind === "WALLET" && !paid.enough;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const path = { id: postId };
      const header = { "Idempotency-Key": key };
      const result =
        kind === "publish"
          ? await bff.POST("/api/v1/me/posts/{id}/publish", { params: { path }, body: { vipLevel: vip as "NORMAL" } })
          : kind === "renew"
            ? await bff.POST("/api/v1/me/posts/{id}/renew", { params: { path, header } })
            : kind === "bump"
              ? await bff.POST("/api/v1/me/posts/{id}/bump", { params: { path, header } })
              : await bff.POST("/api/v1/me/posts/{id}/vip", { params: { path, header }, body: { vipLevel: vip as "NORMAL" } });
      if (!result.data) {
        const code = errorCode(result.error);
        setError({ text: errorMessage(result.error), topUp: code === "INSUFFICIENT_BALANCE" });
        return;
      }
      const payment = result.data.payment;
      const how =
        payment.paidBy === "QUOTA"
          ? "Đã dùng 1 lượt gói."
          : payment.amount > 0
            ? `Đã trừ ${formatVnd(payment.amount)} từ ví.`
            : "";
      onDone(`${TITLES[kind]} thành công. ${how}`.trim());
    } catch {
      setError({ text: "Không kết nối được, vui lòng thử lại.", topUp: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={TITLES[kind]} onClose={onClose}>
      <p className="text-sm text-text-secondary">{EXPLAIN[kind]}</p>

      {kind === "publish" || kind === "vip" ? (
        <fieldset className="mt-4">
          <legend className="text-sm font-medium text-text-secondary">{kind === "vip" ? "Cấp mới" : "Cấp tin"}</legend>
          <div className="mt-2 flex flex-col gap-2">
            {choices.map((level) => {
              const option = kind === "vip" && vipRank(level.code) < vipRank(currentVip) ? ({ kind: "FREE" } as HowPaid) : howPaid(pricing, ACTION[kind], level.code);
              return (
                <label
                  key={level.code}
                  className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-sm border px-3 py-2 ${
                    vip === level.code ? "border-action bg-action-soft" : "border-border"
                  }`}
                >
                  <input
                    type="radio"
                    name="vip"
                    value={level.code}
                    checked={vip === level.code}
                    onChange={() => setVip(level.code)}
                    className="size-4 accent-action"
                  />
                  <span className="flex-1 font-medium">{level.label}</span>
                  <span className="text-right text-sm text-text-secondary">
                    <PaymentLine paid={option} />
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <p className="mt-4 rounded-sm bg-surface-muted p-3">
          <PaymentLine paid={paid} />
        </p>
      )}

      <p className="mt-3 text-sm text-text-secondary">
        Số dư ví: <strong className="tabular-nums text-text">{formatVnd(pricing.spendable)}</strong>
        {" · "}
        <Link href="/vi-tien" className="text-action-hover underline">
          Nạp tiền
        </Link>
      </p>

      {short && !error ? (
        <div className="mt-3">
          <Notice tone="error">Số dư không đủ cho lựa chọn này. Hãy nạp thêm tiền hoặc mua gói đăng tin.</Notice>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <Notice tone="error">
            {error.text}{" "}
            {error.topUp ? (
              <>
                <Link href="/vi-tien" className="underline">
                  Nạp tiền
                </Link>{" "}
                hoặc{" "}
                <Link href="/goi-dang-tin" className="underline">
                  mua gói
                </Link>
                .
              </>
            ) : null}
          </Notice>
        </div>
      ) : null}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={buttonSecondary} onClick={onClose} disabled={busy}>
          Huỷ
        </button>
        <button
          type="button"
          className={buttonPrimary}
          onClick={confirm}
          disabled={busy || paid.kind === "UNAVAILABLE" || short}
        >
          {busy ? "Đang xử lý…" : paid.kind === "WALLET" ? `Thanh toán ${formatVnd(paid.amount)}` : "Xác nhận"}
        </button>
      </div>
    </Dialog>
  );
}
