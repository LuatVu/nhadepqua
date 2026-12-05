import { describe, expect, it } from "vitest";
import { amountError, parseAmount } from "./topup-form";

describe("top-up amount", () => {
  it("reads dotted and plain numbers", () => {
    expect(parseAmount("1.000.000")).toBe(1_000_000);
    expect(parseAmount("200000")).toBe(200_000);
    expect(parseAmount("50.000đ")).toBe(50_000);
    expect(parseAmount("abc")).toBeNaN();
  });

  it("enforces the API's limits", () => {
    expect(amountError(5_000)).toContain("Tối thiểu");
    expect(amountError(60_000_000)).toContain("Tối đa");
    expect(amountError(10_500)).toContain("bội số");
    expect(amountError(Number.NaN)).toContain("bằng số");
    expect(amountError(100_000)).toBeNull();
  });
});
