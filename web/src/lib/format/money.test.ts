import { describe, expect, it } from "vitest";
import { formatDateTime, formatVnd, formatVndSigned } from "./money";

describe("formatVnd", () => {
  it("writes exact VND with dot separators", () => {
    expect(formatVnd(50_000)).toBe("50.000đ");
    expect(formatVnd(10_500_000)).toBe("10.500.000đ");
    expect(formatVnd(0)).toBe("0đ");
  });

  it("signs ledger amounts", () => {
    expect(formatVndSigned(20_000)).toBe("+20.000đ");
    expect(formatVndSigned(-5_000)).toBe("-5.000đ");
  });

  it("shows Vietnam time", () => {
    expect(formatDateTime("2026-12-05T07:30:00Z")).toContain("14:30");
  });
});
