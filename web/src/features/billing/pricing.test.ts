import { describe, expect, it } from "vitest";
import { howPaid, vipLevels, type Pricing, type PostFee } from "./pricing";

const fee = (action: string, vip: string, amount: number): PostFee => ({
  action: { code: action, label: action },
  vipLevel: { code: vip, label: vip },
  amount,
  durationDays: action === "POST_PUBLISH" || action === "POST_RENEW" ? 30 : null,
});

const base: Pricing = {
  fees: [
    fee("POST_PUBLISH", "DIAMOND", 200_000),
    fee("POST_PUBLISH", "GOLD", 100_000),
    fee("POST_PUBLISH", "NORMAL", 20_000),
    fee("POST_RENEW", "NORMAL", 20_000),
    fee("POST_BUMP", "NORMAL", 5_000),
  ],
  quota: [
    {
      packageCode: "FREE_MONTHLY",
      packageName: "Tin thường miễn phí",
      isFree: true,
      vipLevel: { code: "NORMAL", label: "Tin thường" },
      remaining: 2,
      total: 5,
      expiresAt: "2026-12-31T17:00:00Z",
    },
  ],
  spendable: 150_000,
  mainBalance: 150_000,
  isFrozen: false,
};

describe("howPaid (BR-01 preview)", () => {
  it("uses a package post for publish and renew when one is left", () => {
    expect(howPaid(base, "POST_PUBLISH", "NORMAL")).toEqual({ kind: "QUOTA", packageName: "Tin thường miễn phí", remaining: 2 });
    expect(howPaid(base, "POST_RENEW", "NORMAL").kind).toBe("QUOTA");
  });

  it("bump never uses package posts", () => {
    expect(howPaid(base, "POST_BUMP", "NORMAL")).toEqual({ kind: "WALLET", amount: 5_000, enough: true });
  });

  it("falls back to the wallet and says when money is short", () => {
    expect(howPaid(base, "POST_PUBLISH", "GOLD")).toEqual({ kind: "WALLET", amount: 100_000, enough: true });
    expect(howPaid(base, "POST_PUBLISH", "DIAMOND")).toEqual({ kind: "WALLET", amount: 200_000, enough: false });
    expect(howPaid({ ...base, isFrozen: true }, "POST_PUBLISH", "GOLD")).toMatchObject({ enough: false });
  });

  it("reports levels without a fee as unavailable", () => {
    expect(howPaid(base, "POST_UPGRADE", "GOLD")).toEqual({ kind: "UNAVAILABLE" });
  });

  it("lists VIP levels lowest first", () => {
    expect(vipLevels(base.fees).map((v) => v.code)).toEqual(["NORMAL", "GOLD", "DIAMOND"]);
  });
});
