import type { Schemas } from "@/lib/api/client";

export type PostFee = Schemas["FeeDto"];
export type QuotaBalance = Schemas["QuotaBalanceDto"];
export type PaidAction = "POST_PUBLISH" | "POST_RENEW" | "POST_BUMP" | "POST_UPGRADE";

/** What the "Quản lý tin" page knows about prices and the user's balances. */
export interface Pricing {
  fees: PostFee[];
  quota: QuotaBalance[];
  /** Main (if positive) + usable promotional credit */
  spendable: number;
  mainBalance: number;
  isFrozen: boolean;
}

export type HowPaid =
  | { kind: "QUOTA"; packageName: string; remaining: number }
  | { kind: "WALLET"; amount: number; enough: boolean }
  | { kind: "FREE" }
  | { kind: "UNAVAILABLE" };

/** Package posts pay only for publishing and renewing (BR-01 steps 1–2). */
const QUOTA_ACTIONS: PaidAction[] = ["POST_PUBLISH", "POST_RENEW"];

export function feeOf(fees: PostFee[], action: PaidAction, vipLevel: string): number | null {
  return fees.find((f) => f.action.code === action && f.vipLevel.code === vipLevel)?.amount ?? null;
}

/**
 * The payment the API is expected to choose, to show before confirming. The API decides
 * for real (and answers 402 when the guess was too optimistic).
 */
export function howPaid(pricing: Pricing, action: PaidAction, vipLevel: string): HowPaid {
  if (QUOTA_ACTIONS.includes(action)) {
    const packages = pricing.quota.filter((q) => q.vipLevel.code === vipLevel && q.remaining > 0);
    if (packages.length) {
      return {
        kind: "QUOTA",
        packageName: packages[0].packageName,
        remaining: packages.reduce((total, q) => total + q.remaining, 0),
      };
    }
  }
  const amount = feeOf(pricing.fees, action, vipLevel);
  if (amount === null) return { kind: "UNAVAILABLE" };
  if (amount === 0) return { kind: "FREE" };
  return { kind: "WALLET", amount, enough: !pricing.isFrozen && pricing.mainBalance >= 0 && pricing.spendable >= amount };
}

/** VIP levels known to the fee table, lowest first (NORMAL, SILVER, GOLD, DIAMOND). */
export function vipLevels(fees: PostFee[]): { code: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const fee of fees) if (fee.action.code === "POST_PUBLISH") seen.set(fee.vipLevel.code, fee.vipLevel.label);
  const order = ["NORMAL", "SILVER", "GOLD", "DIAMOND"];
  return [...seen].map(([code, label]) => ({ code, label })).sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
}

export function vipRank(code: string): number {
  return ["NORMAL", "SILVER", "GOLD", "DIAMOND"].indexOf(code) + 1;
}
